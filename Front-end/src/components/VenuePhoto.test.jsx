import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import VenuePhoto from "./VenuePhoto";

afterEach(cleanup);
test("venue photos use only their own URLs, with a clear fallback and recovery", () => {
  const { rerender } = render(<VenuePhoto src="/media/one.png" name="سالن یک" />);
  expect(screen.getByRole("img")).toHaveAttribute("src", "/media/one.png");
  fireEvent.error(screen.getByRole("img"));
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  expect(screen.getByText("تصویر سالن موجود نیست")).toBeVisible();
  rerender(<VenuePhoto src="/media/two.png" name="سالن دو" />);
  expect(screen.getByRole("img", { name: "سالن دو" })).toHaveAttribute("src", "/media/two.png");
  rerender(<VenuePhoto name="سالن سه" />);
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
});
