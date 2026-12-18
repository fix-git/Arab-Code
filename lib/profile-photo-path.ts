export const legacyPhotoPattern = /^https:\/\/i\.ibb\.co\/[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+$/;

export const photoIdPattern = /^[A-Za-z0-9_-]{32}$/;
export const maxPhotoBytes = 512 * 1024;
export const photoPath = (id: string) => "/api/profile/photo/" + id;
export function photoId(url: string) {
  const id = url.slice(photoPath("").length);
  return photoIdPattern.test(id) && url === photoPath(id) ? id : null;
}
