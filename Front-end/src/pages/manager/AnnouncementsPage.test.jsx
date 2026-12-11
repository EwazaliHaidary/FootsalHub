import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import AnnouncementsPage from "./AnnouncementsPage";
import VenueAnnouncementList from "../../components/VenueAnnouncementList";
import { announcementService } from "../../services/announcementService";

vi.mock("../../hooks/useAuth", () => ({ useAuth: () => ({ user: { id: 5 } }) }));
vi.mock("./useVenueScope", () => ({
  useVenueScope: () => {
    const venue = { id: 2, name: "سالن کابل", slug: "kabul", access: { announcement: true } };
    return { venue, venues: [venue], select: vi.fn(), isLoading: false };
  },
}));
vi.mock("../../services/announcementService", () => ({
  announcementService: { publicList: vi.fn(), managedList: vi.fn(), save: vi.fn() },
}));

const mount = (element) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{element}</QueryClientProvider>);
afterEach(() => { cleanup(); vi.resetAllMocks(); });

test("manager creates a draft for the selected venue then publishes it", async () => {
  let current;
  announcementService.managedList.mockImplementation(async () => ({ results: current ? [current] : [] }));
  announcementService.save.mockImplementation(async (venueId, id, fields) => {
    expect(venueId).toBe(2);
    current = { ...fields, id: id || 7 };
    return current;
  });
  mount(<AnnouncementsPage />);
  fireEvent.change(screen.getByLabelText("عنوان"), { target: { value: "برنامهٔ بازی" } });
  fireEvent.change(screen.getByLabelText("متن اعلامیه"), { target: { value: "فردا برگزار می‌شود." } });
  fireEvent.click(screen.getByRole("button", { name: "ذخیرهٔ اعلامیه" }));
  fireEvent.click(await screen.findByRole("button", { name: "ویرایش: برنامهٔ بازی" }));
  expect(screen.getByRole("checkbox")).not.toBeChecked();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "ذخیرهٔ اعلامیه" }));
  expect(await screen.findByText(/منتشرشده/)).toBeInTheDocument();
  expect(announcementService.save).toHaveBeenLastCalledWith(2, 7, expect.objectContaining({ is_published: true }));
});

test("public announcements render message body as text only", async () => {
  announcementService.publicList.mockResolvedValue({ results: [{ id: 3, title: "پیام سالن", body: "<strong>متن ساده</strong>" }] });
  const view = mount(<VenueAnnouncementList slug="kabul" />);
  expect(await screen.findByText("<strong>متن ساده</strong>")).toBeInTheDocument();
  expect(view.container.querySelector("strong")).toBeNull();
  expect(announcementService.publicList).toHaveBeenCalledWith("kabul", 1);
});
