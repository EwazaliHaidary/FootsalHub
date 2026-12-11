export function bookingErrorMessage(error) {
  const details = error?.response?.data?.error;
  const startTime = details?.fields?.start_at;
  const exactMessage = Array.isArray(startTime) ? startTime[0] : startTime;

  if (typeof exactMessage === "string" && exactMessage.trim()) {
    return exactMessage;
  }

  if (details?.code === "validation_error") {
    return "Check your court, date and time, then try again.";
  }

  return details?.message ||
    "We could not create that booking. Please try again.";
}

export function bookingNeedsAvailabilityRefresh(error) {
  return error?.response?.status === 400 &&
    Boolean(error.response.data?.error?.fields?.start_at);
}
