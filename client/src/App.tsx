import { Routes, Route, Navigate } from "react-router-dom";
import { RequireAuth } from "./components/RequireAuth";
import { LoginScreen } from "./routes/LoginScreen";
import { QueryScreen } from "./routes/QueryScreen";
import { ProgressScreen } from "./routes/ProgressScreen";
import { ReportScreen } from "./routes/ReportScreen";
import { SourcesScreen } from "./routes/SourcesScreen";
import { HistoryScreen } from "./routes/HistoryScreen";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginScreen />} />
      <Route path="/" element={<RequireAuth><QueryScreen /></RequireAuth>} />
      <Route path="/runs/:id" element={<RequireAuth><ProgressScreen /></RequireAuth>} />
      <Route path="/runs/:id/report" element={<RequireAuth><ReportScreen /></RequireAuth>} />
      <Route path="/runs/:id/sources" element={<RequireAuth><SourcesScreen /></RequireAuth>} />
      <Route path="/history" element={<RequireAuth><HistoryScreen /></RequireAuth>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
