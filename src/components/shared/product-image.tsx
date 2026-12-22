import { useEffect, useRef, useState, type ImgHTMLAttributes } from 'react';
import {
  fileStorageApi,
  getFileStorageIdFromImageUrl,
} from '@/lib/file-storage/file-storage-api';

type ProductImageProps = Omit<
  ImgHTMLAttributes<HTMLImageElement>,
  'src' | 'onError'
> & {
  src?: string;
  fileId?: string | null;
  onUrlRefresh?: (url: string) => void;
};

export function ProductImage({
  src,
  fileId,
  onUrlRefresh,
  ...imageProps
}: ProductImageProps) {
  const imageId = fileId || getFileStorageIdFromImageUrl(src ?? '');
  const imageIdentity = JSON.stringify([imageId ?? '', src ?? '']);
  const [resolvedImage, setResolvedImage] = useState<{
    identity: string;
    url: string;
  } | null>(null);
  const [refreshedIdentity, setRefreshedIdentity] = useState<string | null>(
    null,
  );
  const sourceRef = useRef(imageIdentity);
  sourceRef.current = imageIdentity;

  const displaySrc =
    resolvedImage?.identity === imageIdentity ? resolvedImage.url : src;

  useEffect(() => {
    let cancelled = false;
    setResolvedImage(null);
    setRefreshedIdentity(null);
    if (src || !imageId)
      return () => {
        cancelled = true;
      };

    void fileStorageApi
      .getViewUrl(imageId)
      .then(({ url }) => {
        if (!cancelled) setResolvedImage({ identity: imageIdentity, url });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          console.error('Unable to load product image view URL.', error);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [imageId, imageIdentity, src]);

  const handleError = async (event: React.SyntheticEvent<HTMLImageElement>) => {
    const imageElement = event.currentTarget;
    if (!imageId) {
      imageElement.style.visibility = 'hidden';
      return;
    }
    if (refreshedIdentity === imageIdentity) {
      console.error(
        'Product image still failed after refreshing its view URL.',
      );
      imageElement.style.visibility = 'hidden';
      return;
    }

    setRefreshedIdentity(imageIdentity);
    try {
      const { url } = await fileStorageApi.refreshViewUrl(imageId);
      if (sourceRef.current !== imageIdentity) return;

      setResolvedImage({ identity: imageIdentity, url });
      onUrlRefresh?.(url);
    } catch (error) {
      console.error('Unable to refresh product image view URL.', error);
      if (sourceRef.current === imageIdentity) {
        imageElement.style.visibility = 'hidden';
      }
    }
  };

  return (
    <img
      {...imageProps}
      src={displaySrc}
      onError={(event) => {
        void handleError(event);
      }}
    />
  );
}
