import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense } from "react";
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from "react-router-dom";

import AndroidEntry from "./components/auth/AndroidEntry";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import { AuthProvider } from "./context/AuthContext.jsx";
import DashboardLayout from "./layouts/DashboardLayout";
import PublicLayout from "./layouts/PublicLayout";
import { androidClient, demoClient } from "./mobile/platform";
import { AndroidThemeProvider } from "./mobile/theme";
import MobileLayout, { MobileHome } from "./mobile/MobileLayout";

const Router = androidClient ? HashRouter : BrowserRouter;
const CustomerLayout = androidClient ? MobileLayout : PublicLayout;

const lazyNamed = (loader, name) =>
  lazy(async () => {
    const module = await loader();
    return { default: module[name] };
  });

const AdminOverview = lazy(() => import("./pages/admin/AdminOverview"));
const AuthPage = lazy(() => import("./pages/auth/AuthPage"));
const BookingPage = lazy(() => import("./pages/customer/BookingPage"));
const BookingConfirmationPage = lazyNamed(
  () => import("./pages/customer/BookingPage"),
  "BookingConfirmationPage",
);
const BookingDetailsPage = lazyNamed(
  () => import("./pages/customer/CustomerPages"),
  "BookingDetailsPage",
);
const CustomerDashboard = lazyNamed(
  () => import("./pages/customer/CustomerPages"),
  "CustomerDashboard",
);
const MyBookingsPage = lazyNamed(
  () => import("./pages/customer/CustomerPages"),
  "MyBookingsPage",
);
const ProfileSettingsPage = lazyNamed(
  () => import("./pages/customer/CustomerPages"),
  "ProfileSettingsPage",
);
const CourtsPage = lazyNamed(
  () => import("./pages/manager/ManagerPages"),
  "CourtsPage",
);
const ManagerBookingsPage = lazyNamed(
  () => import("./pages/manager/ManagerPages"),
  "ManagerBookingsPage",
);
const SchedulesPage = lazyNamed(
  () => import("./pages/manager/ManagerPages"),
  "SchedulesPage",
);
const VenueManagementPage = lazyNamed(
  () => import("./pages/manager/ManagerPages"),
  "VenueManagementPage",
);
const ManagerDashboardPage = lazyNamed(() => import("./pages/manager/InsightsPages"), "ManagerDashboardPage");
const ReportsPage = lazyNamed(() => import("./pages/manager/InsightsPages"), "ReportsPage");
const CustomersPage = lazyNamed(() => import("./pages/manager/RecordsPages"), "CustomersPage");
const FinancePage = lazyNamed(() => import("./pages/manager/RecordsPages"), "FinancePage");
const BookingCalendarPage = lazyNamed(() => import("./pages/manager/CalendarPage"), "BookingCalendarPage");
const AnnouncementsPage = lazy(() => import("./pages/manager/AnnouncementsPage"));
const StaffPage = lazyNamed(() => import("./pages/manager/StaffPage"), "StaffPage");
const ExploreVenuesPage = lazyNamed(
  () => import("./pages/public/PublicPages"),
  "ExploreVenuesPage",
);
const HomePage = lazyNamed(
  () => import("./pages/public/PublicPages"),
  "HomePage",
);
const InfoPage = lazyNamed(
  () => import("./pages/public/PublicPages"),
  "InfoPage",
);
const VenueDetailsPage = lazy(() => import("./pages/public/VenueDetailsPage"));

const DemoFinancePage = lazy(() => import("./mobile/DemoFinancePage"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 60_000,
    },
  },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AndroidThemeProvider>
        <Router>
          <Suspense
            fallback={<div className="route-loading">در حال بارگذاری فوتسال هاب…</div>}
          >
            <Routes>
              <Route element={<AndroidEntry />}>
                <Route element={<CustomerLayout />}>
                  <Route index element={androidClient ? <MobileHome /> : <HomePage />} />
                  {demoClient && <Route path="demo-finance" element={<DemoFinancePage />} />}
                  <Route path="venues" element={<ExploreVenuesPage />} />
                  <Route path="venues/:slug" element={<VenueDetailsPage />} />
                  <Route path="book/:slug" element={<BookingPage />} />
                  <Route path="booking-confirmed" element={<BookingConfirmationPage />} />
                  <Route path="how-it-works" element={<InfoPage type="how-it-works" />} />
                  <Route path="about" element={<InfoPage type="about" />} />
                  <Route path="contact" element={<InfoPage type="contact" />} />
                  <Route element={<ProtectedRoute />}>
                    <Route path="account" element={<CustomerDashboard />} />
                    <Route path="account/bookings" element={<MyBookingsPage />} />
                    <Route path="account/bookings/:id" element={<BookingDetailsPage />} />
                    <Route path="account/settings" element={<ProfileSettingsPage />} />
                  </Route>
                </Route>
              </Route>

              <Route path="login" element={<AuthPage key="login" />} />
              <Route path="register" element={<AuthPage key="register" mode="register" />} />

              {!demoClient && <Route element={<ProtectedRoute roles={["venue_manager"]} androidManager={androidClient} />}>
                <Route path="manager" element={<DashboardLayout />}>
                  <Route index element={<ManagerDashboardPage />} />
                  <Route path="venue" element={<VenueManagementPage />} />
                  <Route path="courts" element={<CourtsPage />} />
                  <Route path="schedules" element={<SchedulesPage />} />
                  <Route path="bookings" element={<ManagerBookingsPage />} />
                  <Route path="calendar" element={<BookingCalendarPage />} />
                  <Route path="customers" element={<CustomersPage />} />
                  <Route path="finance" element={<FinancePage />} />
                  <Route path="reports" element={<ReportsPage />} />
                  <Route path="staff" element={<StaffPage />} />
                  <Route path="announcements" element={<AnnouncementsPage />} />
                </Route>
              </Route>}

              {!androidClient && <Route element={<ProtectedRoute superuserOnly />}>
                <Route path="admin" element={<DashboardLayout area="admin" />}>
                  <Route index element={<AdminOverview />} />
                </Route>
              </Route>}

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </Router>
        </AndroidThemeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
