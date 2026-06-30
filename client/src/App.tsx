import { Routes, Route, Navigate } from "react-router-dom";
import { QueryScreen } from "./routes/QueryScreen";
import { ProgressScreen } from "./routes/ProgressScreen";
import { ReportScreen } from "./routes/ReportScreen";
import { SourcesScreen } from "./routes/SourcesScreen";
import { HistoryScreen } from "./routes/HistoryScreen";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<QueryScreen />} />
      <Route path="/runs/:id" element={<ProgressScreen />} />
      <Route path="/runs/:id/report" element={<ReportScreen />} />
      <Route path="/runs/:id/sources" element={<SourcesScreen />} />
      <Route path="/history" element={<HistoryScreen />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
