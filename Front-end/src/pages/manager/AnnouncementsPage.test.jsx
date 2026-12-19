import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
afterEach(() => { cleanup(); onlineManager.setOnline(true); vi.resetAllMocks(); });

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

test("an interrupted publication keeps the draft and never resends on reconnect", async () => {
  announcementService.managedList.mockResolvedValue({ results: [] });
  announcementService.save.mockRejectedValueOnce(new Error("Offline")).mockResolvedValueOnce({ id: 10 });
  mount(<AnnouncementsPage />);
  await screen.findByText("هنوز اعلامیه‌ای نیست.");
  fireEvent.change(screen.getByLabelText("عنوان"), { target: { value: "پیام نمونه" } });
  fireEvent.change(screen.getByLabelText("متن اعلامیه"), { target: { value: "فقط آزمون محلی" } });
  fireEvent.click(screen.getByRole("checkbox"));
  onlineManager.setOnline(false);
  fireEvent.click(screen.getByRole("button", { name: "ذخیرهٔ اعلامیه" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("ذخیرهٔ اعلامیه تأیید نشد");
  expect(screen.getByLabelText("عنوان")).toHaveValue("پیام نمونه");
  expect(screen.getByRole("checkbox")).toBeChecked();
  await act(async () => { onlineManager.setOnline(true); });
  await waitFor(() => expect(announcementService.managedList).toHaveBeenCalledTimes(2));
  fireEvent.click(screen.getByRole("button", { name: "تلاش دوباره" }));
  await waitFor(() => expect(announcementService.managedList).toHaveBeenCalledTimes(3));
  expect(announcementService.save).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText("عنوان")).toBeDisabled();
  const first = announcementService.save.mock.calls[0];
  expect(first[2].request_id).toMatch(/^[0-9a-f-]{36}$/);
  fireEvent.click(screen.getByRole("button", { name: "ارسال دوبارهٔ همین اعلامیه" }));
  expect(await screen.findByText("اعلامیه ذخیره شد.")).toBeVisible();
  expect(announcementService.save.mock.calls).toEqual([first, first]);
  expect(screen.getByLabelText("عنوان")).toBeEnabled();
});

test("a failed public announcement request is not presented as an empty list", async () => {
  onlineManager.setOnline(false);
  announcementService.publicList.mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValue({ results: [{ id: 9, title: "پیام نمونه", body: "اعلامیهٔ ساختگی" }] });
  mount(<VenueAnnouncementList slug="kabul" />);
  expect(await screen.findByRole("alert")).toHaveTextContent("اعلامیه‌ها بارگیری نشدند");
  fireEvent.click(screen.getByRole("button", { name: "تلاش دوباره" }));
  expect(await screen.findByText("اعلامیهٔ ساختگی")).toBeVisible();
  expect(announcementService.publicList.mock.calls).toEqual([["kabul", 1], ["kabul", 1]]);
});
