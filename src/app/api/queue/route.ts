import { handle } from "@/lib/api";
import { clearFinished, queueStatus } from "@/lib/queue";

export async function GET() {
  return handle(() => ({ queue: queueStatus() }));
}

export async function DELETE() {
  return handle(() => {
    clearFinished();
    return { queue: queueStatus() };
  });
}
