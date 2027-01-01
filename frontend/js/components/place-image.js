const SENSITIVE_IMAGE_QUERY_KEY = /^(?:(?:access|auth|refresh|api)_?token|token|password|secret|api[_-]?key)$/i;

export function createPlaceImage(imageUrl, alt) {
  if (typeof imageUrl !== "string" || imageUrl.trim() === "") {
    return null;
  }

  let url;
  try {
    url = new URL(imageUrl, document.baseURI);
  } catch {
    return null;
  }
  if (
    !["http:", "https:"].includes(url.protocol)
    || url.username !== ""
    || url.password !== ""
    || [...url.searchParams.keys()].some((key) => SENSITIVE_IMAGE_QUERY_KEY.test(key))
  ) {
    return null;
  }

  const image = document.createElement("img");
  image.className = "place-card__image";
  image.src = url.href;
  image.alt = alt;
  image.loading = "lazy";
  image.referrerPolicy = "no-referrer";
  image.addEventListener("error", () => {
    const fallback = document.createElement("p");
    fallback.className = "place-card__image-fallback";
    fallback.textContent = "Image unavailable";
    image.replaceWith(fallback);
  }, { once: true });
  return image;
}