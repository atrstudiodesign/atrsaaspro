export const googleReviewPattern = /^https:\/\/(?:g\.page\/r\/[A-Za-z0-9_-]{4,128}\/review|search\.google\.com\/local\/writereview\?placeid=[A-Za-z0-9_-]{4,255})$/;
export function reviewLink(input) {
  const value = typeof input === "string" ? input.trim() : "";
  return googleReviewPattern.test(value) ? value : "";
}
