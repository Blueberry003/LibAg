// Turns an Axios error into a sentence the user can act on
export function getErrorMessage(error, fallback) {
  if (error?.code === "ERR_CANCELED") return "";
  if (!error?.response) return "Cannot reach the server. Check that the backend is running.";
  return error.response.data?.message || fallback;
}

export function isCanceled(error) {
  return error?.code === "ERR_CANCELED";
}
