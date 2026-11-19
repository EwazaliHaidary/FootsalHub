import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import { AuthProvider } from "./context/AuthContext.jsx";
import DashboardLayout from "./layouts/DashboardLayout";
import PublicLayout from "./layouts/PublicLayout";
import AdminOverview from "./pages/admin/AdminOverview";
import AuthPage from "./pages/auth/AuthPage";
import BookingPage from "./pages/customer/BookingPage";
import { ManagerBookingsPage, CourtsPage, ManagerOverview, SchedulesPage, VenueManagementPage } from "./pages/manager/ManagerPages";
import { ExploreVenuesPage, HomePage, InfoPage } from "./pages/public/PublicPages";
import VenueDetailsPage from "./pages/public/VenueDetailsPage";

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 60_000 } } });

export default function App() {
  return <QueryClientProvider client={queryClient}><AuthProvider><BrowserRouter><Routes>
    <Route element={<PublicLayout />}>
      <Route index element={<HomePage />} />
      <Route path="venues" element={<ExploreVenuesPage />} />
      <Route path="venues/:slug" element={<VenueDetailsPage />} />
      <Route path="book/:slug" element={<BookingPage />} />
      <Route path="how-it-works" element={<InfoPage type="how-it-works" />} />
      <Route path="about" element={<InfoPage type="about" />} />
      <Route path="contact" element={<InfoPage type="contact" />} />
    </Route>
    <Route path="login" element={<AuthPage />} />
    <Route path="register" element={<AuthPage mode="register" />} />
    <Route element={<ProtectedRoute roles={["venue_manager"]} />}>
      <Route path="manager" element={<DashboardLayout />}>
        <Route index element={<ManagerOverview />} />
        <Route path="venue" element={<VenueManagementPage />} />
        <Route path="courts" element={<CourtsPage />} />
        <Route path="schedules" element={<SchedulesPage />} />
        <Route path="bookings" element={<ManagerBookingsPage />} />
      </Route>
    </Route>
    <Route element={<ProtectedRoute staffOnly />}><Route path="admin" element={<DashboardLayout area="admin" />}><Route index element={<AdminOverview />} /></Route></Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></BrowserRouter></AuthProvider></QueryClientProvider>;
}
