import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./apiClient", () => ({
  apiClient: {
    get: vi.fn(),
  },
}));

import { apiClient } from "./apiClient";
import { venueService } from "./venueService";

describe("venueService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("maps paginated API venues into the UI venue shape", async () => {
    apiClient.get.mockResolvedValue({
      data: {
        results: [
          {
            id: 7,
            name: "Central Arena",
            slug: "central-arena",
            phone_number: "+93700000001",
            image_url: "https://example.test/arena.jpg",
            is_active: true,
            courts: [
              {
                id: 4,
                name: "Court One",
                is_active: true,
                default_booking_duration: 90,
                schedules: [],
              },
            ],
          },
        ],
      },
    });

    const venues = await venueService.getAll({ city: "Kabul" });

    expect(apiClient.get).toHaveBeenCalledWith("/venues/", {
      params: { city: "Kabul" },
    });
    expect(venues[0]).toMatchObject({
      image: "https://example.test/arena.jpg",
      phone: "+93700000001",
      isActive: true,
    });
    expect(venues[0].courts[0]).toMatchObject({
      duration: 90,
      isActive: true,
    });
  });

  it("returns the real list of public cities", async () => {
    apiClient.get.mockResolvedValue({ data: { cities: ["Herat", "Kabul"] } });

    await expect(venueService.cities()).resolves.toEqual(["Herat", "Kabul"]);
    expect(apiClient.get).toHaveBeenCalledWith("/venues/cities/");
  });
});
