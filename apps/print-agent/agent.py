import os
import sys
import time
import tempfile
import logging
import subprocess
from typing import List, Dict, Any, Optional
import requests
from dotenv import load_dotenv

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(SCRIPT_DIR, ".env"))
load_dotenv(os.path.join(SCRIPT_DIR, "..", "..", ".env"))

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
logger = logging.getLogger("smartprint-agent")

API_BASE_URL = os.getenv("API_BASE_URL", "http://localhost:4000").rstrip("/")
AGENT_ID = os.getenv("AGENT_ID", "shop-pc-01")
AGENT_SECRET = (
    os.getenv("AGENT_SECRET")
    or os.getenv("PRINT_AGENT_SHARED_SECRET")
    or "dev-agent-secret-change-in-production"
)
POLL_INTERVAL = int(os.getenv("POLL_INTERVAL_SECONDS", "4"))
SIMULATION_MODE = os.getenv("SIMULATION_MODE", "true").lower() == "true"
PRINTER_COMMAND = os.getenv("PRINTER_COMMAND", "").strip()

HEADERS = {
    "x-agent-id": AGENT_ID,
    "x-agent-secret": AGENT_SECRET,
}


def discover_windows_printers() -> List[Dict[str, Any]]:
    """
    Discovers installed printers on Windows 10/11 using win32print.
    In SIMULATION_MODE, also exposes a clearly labeled simulated printer
    if no physical printers are found or simulation is enabled.
    """
    printers: List[Dict[str, Any]] = []

    if sys.platform == "win32" and not SIMULATION_MODE:
        try:
            import win32print  # type: ignore

            flags = win32print.PRINTER_ENUM_LOCAL | win32print.PRINTER_ENUM_CONNECTIONS
            raw_printers = win32print.EnumPrinters(flags)
            for _flags, _desc, name, _comment in raw_printers:
                status = "unknown"
                last_error = None
                try:
                    handle = win32print.OpenPrinter(name)
                    info = win32print.GetPrinter(handle, 2)
                    win32print.ClosePrinter(handle)
                    status_code = info.get("Status", 0)
                    if status_code == 0:
                        status = "online"
                    elif status_code & 0x00000080:  # PRINTER_STATUS_OFFLINE
                        status = "offline"
                    elif status_code & 0x00000002:  # PRINTER_STATUS_ERROR
                        status = "error"
                        last_error = f"Windows spooler status code: {status_code}"
                    else:
                        status = "unknown"
                except Exception as exc:
                    status = "unknown"
                    last_error = str(exc)

                printers.append(
                    {
                        "name": name,
                        "systemName": name,
                        "status": status,
                        "supportsDuplex": False,
                        "supportsColor": True,
                        "isSimulated": False,
                        "lastError": last_error,
                    }
                )
        except ImportError:
            logger.warning("pywin32 not installed; falling back to simulated printer.")

    if SIMULATION_MODE or len(printers) == 0:
        printers.append(
            {
                "name": "Simulated Shop Printer (Demo Mode)",
                "systemName": "SIMULATED_PRINTER_01",
                "status": "online",
                "supportsDuplex": True,
                "supportsColor": True,
                "isSimulated": True,
                "lastError": None,
            }
        )

    return printers


def send_heartbeat(printers: List[Dict[str, Any]]) -> None:
    try:
        resp = requests.post(
            f"{API_BASE_URL}/api/agent/heartbeat",
            json={"printers": printers},
            headers=HEADERS,
            timeout=10,
        )
        if resp.status_code != 200:
            logger.warning("Heartbeat failed (%s): %s", resp.status_code, resp.text)
    except Exception as exc:
        logger.error("Heartbeat error: %s", exc)


def update_job_status(
    order_id: str,
    status: str,
    message: Optional[str] = None,
    failure_reason: Optional[str] = None,
) -> None:
    payload: Dict[str, Any] = {"status": status}
    if message:
        payload["message"] = message
    if failure_reason:
        payload["failureReason"] = failure_reason

    try:
        resp = requests.post(
            f"{API_BASE_URL}/api/agent/jobs/{order_id}/status",
            json=payload,
            headers=HEADERS,
            timeout=10,
        )
        if resp.status_code != 200:
            logger.warning("Status update failed for %s: %s", order_id, resp.text)
    except Exception as exc:
        logger.error("Failed to update job status for %s: %s", order_id, exc)


def print_pdf_file(pdf_path: str, printer_name: str, copies: int) -> None:
    """
    Sends the PDF to the selected Windows printer.
    In SIMULATION_MODE, simulates spooling without touching physical hardware.
    """
    if SIMULATION_MODE or printer_name == "Simulated Shop Printer (Demo Mode)":
        logger.info(
            "[SIMULATION] Pretending to print %s (%d copies) on %s",
            pdf_path,
            copies,
            printer_name,
        )
        time.sleep(1.5)
        return

    if PRINTER_COMMAND:
        # Safe configurable command using explicit argv list (no shell=True)
        cmd = [
            part.replace("{file}", pdf_path).replace("{printer}", printer_name)
            for part in PRINTER_COMMAND.split()
        ]
        subprocess.run(cmd, check=True, timeout=60)
        return

    if sys.platform == "win32":
        import win32api  # type: ignore
        import win32print  # type: ignore

        win32print.SetDefaultPrinter(printer_name)
        for _ in range(copies):
            win32api.ShellExecute(0, "print", pdf_path, None, ".", 0)
            time.sleep(1.0)
    else:
        raise RuntimeError("Physical printing is only supported on Windows 10/11.")


def process_next_job() -> None:
    try:
        resp = requests.get(
            f"{API_BASE_URL}/api/agent/jobs/next",
            headers=HEADERS,
            timeout=10,
        )
        if resp.status_code != 200:
            return
        job = resp.json().get("job")
        if not job:
            return

        order_id = job["orderId"]
        token = job.get("downloadToken")
        printer_name = job.get("assignedPrinterName") or "Simulated Shop Printer (Demo Mode)"
        copies = int(job.get("copies", 1))

        logger.info("Picked up job %s for printer %s", order_id, printer_name)
        update_job_status(order_id, "printing", f"Downloading PDF for {printer_name}...")

        dl_resp = requests.get(
            f"{API_BASE_URL}/api/agent/jobs/{order_id}/download",
            params={"token": token},
            headers=HEADERS,
            timeout=30,
        )
        if dl_resp.status_code != 200:
            update_job_status(
                order_id,
                "failed",
                failure_reason=f"PDF download failed ({dl_resp.status_code}).",
            )
            return

        with tempfile.NamedTemporaryFile(delete=False, suffix=".pdf") as tmp:
            tmp.write(dl_resp.content)
            tmp_path = tmp.name

        try:
            print_pdf_file(tmp_path, printer_name, copies)
            # Honest status: OS spooler accepted the job
            update_job_status(
                order_id,
                "sent_to_printer",
                f"Document sent to '{printer_name}' (awaiting physical confirmation).",
            )
            if SIMULATION_MODE:
                time.sleep(1.0)
                update_job_status(
                    order_id,
                    "completed",
                    "[SIMULATION] Demo print job completed.",
                )
        finally:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)

    except Exception as exc:
        logger.error("Error processing job: %s", exc)


def main() -> None:
    logger.info(
        "Starting SmartPrint Agent (%s) | API=%s | SIMULATION_MODE=%s",
        AGENT_ID,
        API_BASE_URL,
        SIMULATION_MODE,
    )
    while True:
        printers = discover_windows_printers()
        send_heartbeat(printers)
        process_next_job()
        time.sleep(POLL_INTERVAL)


if __name__ == "__main__":
    main()
