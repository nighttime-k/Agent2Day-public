import AdminDashboard from "./AdminDashboard";
import { EditorialWorkspaceProvider } from "./EditorialWorkspaceContext";

export default function AdminLayout() {
  return (
    <EditorialWorkspaceProvider>
      <AdminDashboard />
    </EditorialWorkspaceProvider>
  );
}
