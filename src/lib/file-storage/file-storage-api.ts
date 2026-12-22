import { Api } from '@/lib/api';

type UploadedFileResponse = {
  id: string;
};

type FileViewUrlResponse = {
  url: string;
  expiresIn: number;
};

const FILE_STORAGE_PATH = '/api/v1/file-storage';
const VIEW_URL_EXPIRY_BUFFER_MS = 30_000;

const viewUrlCache = new Map<
  string,
  FileViewUrlResponse & { expiresAtMs: number }
>();
const viewUrlRequests = new Map<string, Promise<FileViewUrlResponse>>();

export function getFileStorageIdFromImageUrl(url: string): string | null {
  const fragment = url.split('#', 2)[1];
  if (!fragment) return null;

  return new URLSearchParams(fragment).get('fileStorageId');
}

async function getViewUrl(
  fileId: string,
  forceRefresh = false,
): Promise<FileViewUrlResponse> {
  const cached = viewUrlCache.get(fileId);
  if (
    !forceRefresh &&
    cached &&
    cached.expiresAtMs - Date.now() > VIEW_URL_EXPIRY_BUFFER_MS
  ) {
    return cached;
  }
  viewUrlCache.delete(fileId);

  const inFlightRequest = viewUrlRequests.get(fileId);
  if (inFlightRequest) return inFlightRequest;

  const request = Api.get<FileViewUrlResponse>(
    `${FILE_STORAGE_PATH}/${encodeURIComponent(fileId)}/view-url`,
  )
    .then(({ data }) => {
      if (typeof data.url !== 'string' || !data.url.trim()) {
        throw new Error('The file view URL response did not include a URL.');
      }
      if (
        typeof data.expiresIn !== 'number' ||
        !Number.isFinite(data.expiresIn) ||
        data.expiresIn <= 0
      ) {
        throw new Error(
          'The file view URL response did not include a valid expiry duration.',
        );
      }

      const expiresAtMs = Date.now() + data.expiresIn * 1000;
      const viewUrl = { ...data, expiresAtMs };
      if (expiresAtMs - Date.now() > VIEW_URL_EXPIRY_BUFFER_MS) {
        viewUrlCache.set(fileId, viewUrl);
      }
      return viewUrl;
    })
    .finally(() => {
      if (viewUrlRequests.get(fileId) === request) {
        viewUrlRequests.delete(fileId);
      }
    });

  viewUrlRequests.set(fileId, request);
  return request;
}

export const fileStorageApi = {
  getViewUrl: (fileId: string) => getViewUrl(fileId),
  refreshViewUrl: (fileId: string) => getViewUrl(fileId, true),
  uploadImage: async (file: File): Promise<{ id: string; url: string }> => {
    const formData = new FormData();
    formData.append('purpose', 'image');
    formData.append('file', file, file.name);

    const response = await Api.post<UploadedFileResponse>(
      `${FILE_STORAGE_PATH}/upload`,
      formData,
    );
    const fileId = response.data?.id;
    if (typeof fileId !== 'string' || !fileId.trim()) {
      throw new Error('The file upload response did not include a file ID.');
    }

    const viewUrl = await getViewUrl(fileId);
    return {
      id: fileId,
      url: viewUrl.url,
    };
  },
};
