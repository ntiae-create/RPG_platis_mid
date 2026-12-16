import { createFileRoute } from "@tanstack/react-router";
import { handleCloudBackup } from "@/lib/backup-cloud.server";

const handle = ({ request }: { request: Request }) =>
  handleCloudBackup(request);

export const Route = createFileRoute("/api/backup")({
  server: {
    handlers: {
      GET: handle,
      POST: handle,
    },
  },
});
