import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { venueService } from "../../services/venueService";
import { VenueManagementPage } from "./ManagerPages";

vi.mock("../../services/venueService", () => ({
  venueService: { managed: vi.fn(), updateManaged: vi.fn() },
}));
const clientList = [];
const first = { id: 51, name: "سالن نخست", city: "کابل", address: "آدرس آزمایشی", phone_number: "", access: { settings: true } };
const second = {...first, id: 52, name: "سالن دوم"};
const photo = () => new File([new Uint8Array([137,80,78,71,13,10,26,10])], "synthetic-hall.png", { type: "image/png" });
async function open() {
  venueService.managed.mockResolvedValue([first, second]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clientList.push(client);
  render(<QueryClientProvider client={client}><VenueManagementPage /></QueryClientProvider>);
  const cover = await screen.findByLabelText("تصویر پوششی سالن");
  return {client, cover, form: cover.closest("form")};
}
afterEach(() => {
  cleanup(); clientList.splice(0).forEach((c) => c.clear()); localStorage.clear();
  onlineManager.setOnline(true); vi.resetAllMocks();
});

test("choosing a hall photo sends nothing until save and submits one file for that hall", async () => {
  let confirm;
  venueService.updateManaged.mockImplementation(() => new Promise((resolve) => { confirm = resolve; }));
  const { cover, form } = await open();
  const file = photo();
  fireEvent.change(cover, { target: { files: [file] } });
  expect(venueService.updateManaged).not.toHaveBeenCalled();
  act(() => { fireEvent.submit(form); fireEvent.submit(form); });
  await waitFor(() => expect(confirm).toBeTypeOf("function"));
  expect(venueService.updateManaged).toHaveBeenCalledTimes(1);
  const [id, data] = venueService.updateManaged.mock.calls[0];
  expect(id).toBe(first.id);
  expect(data.get("image")).toEqual(file);
  expect(data.get("logo")).toBeNull();
  expect(screen.getByLabelText("انتخاب سالن")).toBeDisabled();
  await act(async () => { confirm({}); });
});

test("a venue removed from the accessible list cannot carry its staged image into the next venue", async () => {
  venueService.updateManaged.mockResolvedValue({});
  const { client, cover } = await open();
  fireEvent.change(cover, { target: { files: [photo()] } });
  await act(async () => {
    venueService.managed.mockResolvedValue([second]);
    client.setQueryData(["managed-venues"], [second]);
  });
  await waitFor(() => expect(screen.getByLabelText("نام سالن")).toHaveValue(second.name));
  fireEvent.submit(screen.getByLabelText("تصویر پوششی سالن").closest("form"));
  await waitFor(() => expect(venueService.updateManaged).toHaveBeenCalledTimes(1));
  expect(venueService.updateManaged).toHaveBeenCalledWith(second.id, expect.objectContaining({ name: second.name }));
  expect(venueService.updateManaged.mock.calls[0][1]).not.toBeInstanceOf(FormData);
});

test("an offline save fails once and never replays the upload automatically", async () => {
  venueService.updateManaged.mockRejectedValue(new Error("offline"));
  const { cover, form } = await open();
  fireEvent.change(cover, { target: { files: [photo()] } });
  onlineManager.setOnline(false);
  fireEvent.submit(form);
  expect(await screen.findByRole("alert")).toHaveTextContent("درخواست انجام نشد");
  await act(async () => { onlineManager.setOnline(true); });
  expect(venueService.updateManaged).toHaveBeenCalledTimes(1);
});
