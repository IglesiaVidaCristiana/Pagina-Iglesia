import {useEffect, useState} from 'react';
import {ImageOff, User} from 'lucide-react';
import {getSignedStorageUrl} from '@/src/lib/supabase';
import {getInitials} from '@/src/lib/formatters';

interface SignedImageProps {
  bucket: string;
  path: string | null | undefined;
  alt: string;
  fallbackLabel?: string;
  variant?: 'avatar' | 'banner';
  className?: string;
  refreshTrigger?: number;
}

export function SignedImage({
  bucket,
  path,
  alt,
  fallbackLabel,
  variant = 'avatar',
  className = '',
  refreshTrigger = 0,
}: SignedImageProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(path));
  const [failed, setFailed] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    if (!path) {
      setUrl(null);
      setLoading(false);
      setFailed(false);
      return;
    }

    setLoading(true);
    setFailed(false);

    getSignedStorageUrl(bucket, path)
      .then((signedUrl) => {
        if (!active) return;
        setUrl(signedUrl);
        if (!signedUrl) setFailed(true);
      })
      .catch(() => {
        if (!active) return;
        setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [bucket, path, refreshTrigger]);

  if (loading) {
    return (
      <div
        className={`animate-pulse bg-slate-200/80 flex items-center justify-center ${className}`}
        aria-label="Cargando imagen"
      />
    );
  }

  if (!path || !url || failed) {
    if (variant === 'banner') {
      return (
        <div
          className={`bg-slate-100 border border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-500 p-6 text-center ${className}`}
        >
          <ImageOff className="w-7 h-7 mb-2 text-slate-400" />
          <p className="text-sm font-medium text-slate-600">
            {fallbackLabel || 'Sin imagen cargada'}
          </p>
        </div>
      );
    }

    return (
      <div
        className={`bg-navy-100 text-navy-900 font-semibold flex items-center justify-center select-none ${className}`}
        aria-label={alt}
      >
        {fallbackLabel ? (
          <span>{getInitials(fallbackLabel)}</span>
        ) : (
          <User className="w-5 h-5 text-navy-700" />
        )}
      </div>
    );
  }

  return (
    <img
      src={url}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
