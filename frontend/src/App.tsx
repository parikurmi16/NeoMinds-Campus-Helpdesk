import { Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute, PublicOnlyRoute } from "./components/ProtectedRoute";
import { AITriageReview } from "./routes/AITriageReview";
import { ApprovedAssignmentHandoff } from "./routes/ApprovedAssignmentHandoff";
import { Login } from "./routes/Login";
import { MyRequests } from "./routes/MyRequests";
import { Register } from "./routes/Register";
import { StaffOverview } from "./routes/StaffOverview";
import { StaffRequestQueue } from "./routes/StaffRequestQueue";
import { StudentDashboard } from "./routes/StudentDashboard";
import { SubmitRequest } from "./routes/SubmitRequest";
import { TeamDashboard } from "./routes/TeamDashboard";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />

      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
      </Route>

      <Route element={<ProtectedRoute allowedRoles={["student"]} />}>
        <Route path="/student" element={<StudentDashboard />} />
        <Route path="/student/submit" element={<SubmitRequest />} />
        <Route path="/student/requests" element={<MyRequests />} />
      </Route>

      <Route element={<ProtectedRoute allowedRoles={["staff"]} />}>
        <Route path="/staff" element={<StaffOverview />} />
        <Route path="/staff/queue" element={<StaffRequestQueue />} />
        <Route path="/staff/triage/:id" element={<AITriageReview />} />
        <Route path="/staff/assignments/:id" element={<ApprovedAssignmentHandoff />} />
      </Route>

      <Route element={<ProtectedRoute allowedRoles={["team"]} />}>
        <Route path="/team" element={<TeamDashboard />} />
      </Route>
    </Routes>
  );
}
