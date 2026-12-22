import { useEffect, useRef, useState } from 'react';
import {
  Store,
  MapPin,
  Phone,
  Mail,
  Hash,
  Percent,
  MessageSquare,
  Save,
  RotateCcw,
  Upload,
  X,
  ShoppingCart,
  Info,
} from 'lucide-react';
import { toast } from 'sonner';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AppButton } from '../components/ui/app-button';
import { PageHeader } from '../components/ui/page-header';
import { AppSelect } from '../components/ui/app-select';
import type { StoreSettings } from '../types/inde';
import { defaultSettings } from '../stores/settings-store';
import {
  useGetCurrentStoreQuery,
  useStoreSettingsQuery,
  useUpdateStoreMutation,
  useUpdateStoreSettingsMutation,
} from '@/lib/stores/store-store';
import { useMeQuery } from '@/lib/auth/auth-store';
import { fileStorageApi } from '@/lib/file-storage/file-storage-api';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';

const settingsSchema = z.object({
  name: z.string().min(1, 'Nama toko wajib diisi'),
  address: z.string(),
  phone: z.string(),
  email: z
    .string()
    .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), {
      message: 'Masukkan email yang valid atau kosongkan',
    }),
  invoicePrefix: z
    .string()
    .min(1, 'Wajib diisi')
    .max(6, 'Maksimal 6 karakter')
    .regex(/^[A-Z0-9-]+$/i, 'Hanya huruf, angka, dan tanda hubung'),
  taxRate: z.number().min(0, 'Minimal 0').max(100, 'Maksimal 100'),
  currency: z.string().min(1, 'Wajib diisi'),
  thankYouMessage: z.string(),
  logoUrl: z.string(),
});

type SettingsForm = z.infer<typeof settingsSchema>;

export default function SettingsPage() {
  const { data: storeData, isSuccess: isStoreLoaded } =
    useGetCurrentStoreQuery();
  const { data: currentUser } = useMeQuery();
  const storeId = currentUser?.store?.storeId;
  const storeSettingsQuery = useStoreSettingsQuery(storeId);
  const updateStoreMutation = useUpdateStoreMutation(storeId);
  const updateStoreSettingsMutation = useUpdateStoreSettingsMutation(storeId);
  const [settings, setSettings] = useState<StoreSettings>(defaultSettings);
  const [logoPreview, setLogoPreview] = useState(settings.logoUrl);
  const [pendingImageFileId, setPendingImageFileId] = useState<
    string | null | undefined
  >(undefined);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [requireClosingStockCount, setRequireClosingStockCount] =
    useState(false);
  const [requireOpeningCash, setRequireOpeningCash] = useState(false);
  const [waSelforderEnabled, setWaSelforderEnabled] = useState(false);
  const [allowNegativeStock, setAllowNegativeStock] = useState(false);
  const [lowStockThreshold, setLowStockThreshold] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    getValues,
    setValue,
    watch,
    formState: { errors, isDirty },
  } = useForm<SettingsForm, unknown, SettingsForm>({
    resolver: zodResolver(settingsSchema),
    defaultValues: settings,
  });

  useEffect(() => {
    if (!isStoreLoaded || !storeData || isDirty) return;

    const nextSettings: StoreSettings = {
      ...getValues(),
      name: storeData.name ?? '',
      address: storeData.address ?? '',
      phone: storeData.phone ?? '',
      logoUrl: storeData.imageUrl ?? '',
    };

    setSettings(nextSettings);
    setLogoPreview(nextSettings.logoUrl);
    setPendingImageFileId(storeData.imageFileId ?? null);
    reset(nextSettings);
  }, [getValues, isDirty, isStoreLoaded, reset, storeData]);

  useEffect(() => {
    if (!storeSettingsQuery.data) return;

    setRequireClosingStockCount(
      storeSettingsQuery.data.requireClosingStockCount,
    );
    setRequireOpeningCash(storeSettingsQuery.data.requireOpeningCash);
    setWaSelforderEnabled(storeSettingsQuery.data.waSelforderEnabled);
    setAllowNegativeStock(storeSettingsQuery.data.allowNegativeStock);
    setLowStockThreshold(
      typeof storeSettingsQuery.data.lowStockThreshold === 'number'
        ? storeSettingsQuery.data.lowStockThreshold
        : 0,
    );
  }, [storeSettingsQuery.data]);

  // Live-preview values from the form
  const watched = watch();

  const onSubmit = async (data: SettingsForm) => {
    if (!storeId) {
      toast.error('Belum ada toko aktif');
      return;
    }

    console.log(data)
    try {
      await updateStoreMutation.mutateAsync({
        name: data.name,
        address: data.address,
        phone: data.phone,
        ...(pendingImageFileId !== undefined
          ? { imageFileId: pendingImageFileId }
          : {}),
      });
      await updateStoreSettingsMutation.mutateAsync({
        requireClosingStockCount,
        requireOpeningCash,
        waSelforderEnabled,
        allowNegativeStock,
        lowStockThreshold,
      });

      const payload: StoreSettings = { ...data, logoUrl: logoPreview };
      setSettings(payload);
      reset(payload);
      toast.success('Pengaturan disimpan', {
        description: `${data.name} berhasil diperbarui.`,
      });
    } catch (error) {
      toast.error('Pengaturan gagal disimpan', {
        description:
          error instanceof Error ? error.message : 'Silakan coba lagi.',
      });
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Pilih file gambar.');
      return;
    }
    if (file.size > 1_500_000) {
      toast.error('Logo terlalu besar', {
        description: 'Ukuran maksimum file 1,5 MB.',
      });
      return;
    }

    setIsUploadingLogo(true);
    try {
      const uploaded = await fileStorageApi.uploadImage(file);
      setPendingImageFileId(uploaded.id);
      setLogoPreview(uploaded.url);
      setValue('logoUrl', uploaded.url, { shouldDirty: true });
      toast.success('Logo toko berhasil diunggah');
    } catch (error) {
      toast.error('Logo toko gagal diunggah', {
        description:
          error instanceof Error ? error.message : 'Silakan coba lagi.',
      });
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const handleRemoveLogo = () => {
    setLogoPreview('');
    setPendingImageFileId(null);
    setValue('logoUrl', '', { shouldDirty: true });
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleReset = () => {
    setSettings(defaultSettings);
    setLogoPreview(defaultSettings.logoUrl);
    reset(defaultSettings);
    toast.success('Pengaturan dikembalikan ke bawaan');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administrasi"
        title="Pengaturan"
        description="Profil toko, konfigurasi kasir, dan penyesuaian struk"
        action={
          <div className="flex flex-wrap gap-2">
            <AppButton variant="secondary-inverted" onClick={handleReset}>
              <RotateCcw size={14} />
              <span className="ml-2">Atur ulang</span>
            </AppButton>
            <AppButton variant="inverted" onClick={handleSubmit(onSubmit)}>
              <Save size={14} />
              <span className="ml-2">Simpan perubahan</span>
            </AppButton>
          </div>
        }
      />

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* ── Store identity ── */}
        <SettingsSection
          title="Identitas toko"
          description="Nama dan logo toko yang digunakan pada struk dan aplikasi."
        >
          <Field
            label="Nama toko"
            required
            error={errors.name?.message}
            icon={Store}
          >
            <input
              {...register('name')}
              placeholder="Contoh: Kopi Senja"
              className={inputClass(!!errors.name)}
            />
          </Field>

          {/* Logo upload */}
          <div>
            <p className="mb-2 text-sm font-medium text-[var(--muted)]">
              Logo toko
            </p>
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]">
                {logoPreview ? (
                  <img
                    src={logoPreview}
                    alt="Pratinjau logo toko"
                    className="h-full w-full object-contain p-1"
                  />
                ) : (
                  <ShoppingCart size={24} className="text-[var(--muted)]" />
                )}
              </div>

              <div className="flex flex-col gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleLogoUpload}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploadingLogo}
                  className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2 text-sm font-medium transition hover:border-[var(--accent)]/40 active:scale-95"
                >
                  <Upload size={14} />
                  {isUploadingLogo ? 'Mengunggah...' : 'Unggah logo'}
                </button>
                {logoPreview && (
                  <button
                    type="button"
                    onClick={handleRemoveLogo}
                    className="inline-flex items-center gap-1.5 text-xs text-[var(--status-danger)] transition hover:opacity-70"
                  >
                    <X size={12} /> Hapus logo
                  </button>
                )}
                <p className="text-xs text-[var(--muted)]">
                  PNG, JPG atau SVG · maksimal 1,5 MB
                </p>
              </div>
            </div>
          </div>
        </SettingsSection>

        {/* ── Contact & location ── */}
        <SettingsSection
          title="Kontak & lokasi"
          description="Dicetak pada struk di bawah nama toko."
        >
          <Field label="Alamat" icon={MapPin}>
            <textarea
              {...register('address')}
              rows={2}
              placeholder="Jl. Contoh No. 1, Jakarta Selatan"
              className={`${inputClass(false)} resize-none`}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Telepon" icon={Phone}>
              <input
                {...register('phone')}
                type="tel"
                placeholder="+62 812 3456 7890"
                className={inputClass(false)}
              />
            </Field>

            <Field label="Email" error={errors.email?.message} icon={Mail}>
              <input
                {...register('email')}
                type="email"
                placeholder="store@example.com"
                className={inputClass(!!errors.email)}
              />
            </Field>
          </div>
        </SettingsSection>

        {/* ── Tax & billing ── */}
        <SettingsSection
          title="Pajak & penagihan"
          description="Pengaturan pajak dan awalan nomor faktur untuk transaksi."
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <Field
              label="Awalan faktur"
              required
              error={errors.invoicePrefix?.message}
              icon={Hash}
              hint={`Pratinjau: ${(watched.invoicePrefix || 'INV').toUpperCase()}-1023`}
            >
              <input
                {...register('invoicePrefix')}
                placeholder="INV"
                maxLength={6}
                className={`${inputClass(!!errors.invoicePrefix)} uppercase`}
              />
            </Field>

            <Field
              label="Tarif pajak (%)"
              error={errors.taxRate?.message}
              icon={Percent}
              hint="Diterapkan pada subtotal setelah diskon"
            >
              <input
                {...register('taxRate', { valueAsNumber: true })}
                type="number"
                min={0}
                max={100}
                step={0.5}
                placeholder="11"
                className={inputClass(!!errors.taxRate)}
              />
            </Field>

            <Field label="Mata uang" required icon={Store}>
              <Controller
                name="currency"
                control={control}
                render={({ field }) => (
                  <AppSelect
                    value={field.value}
                    onValueChange={field.onChange}
                    options={[
                      { value: 'IDR', label: 'IDR — Rupiah' },
                      { value: 'USD', label: 'USD — US Dollar' },
                      { value: 'SGD', label: 'SGD — Singapore Dollar' },
                      { value: 'MYR', label: 'MYR — Malaysian Ringgit' },
                    ]}
                    className={selectClass()}
                    aria-label="Mata uang"
                  />
                )}
              />
            </Field>
          </div>
        </SettingsSection>

        <SettingsSection
          title="Operasional kasir"
          description="Pengaturan yang digunakan saat membuka dan menutup sesi kasir."
        >
          {storeSettingsQuery.isLoading ? (
            <p className="text-sm text-[var(--muted)]">
              Memuat pengaturan toko...
            </p>
          ) : storeSettingsQuery.isError ? (
            <p className="text-sm text-[var(--status-danger)]">
              Pengaturan toko tidak dapat dimuat.
            </p>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              <CashierSettingToggle
                label="Wajib hitung stok penutup"
                description="Kasir wajib menghitung stok penutup sebelum menutup sesi."
                checked={requireClosingStockCount}
                onChange={setRequireClosingStockCount}
              />
              <CashierSettingToggle
                label="Wajib uang kas awal"
                description="Kasir wajib memasukkan jumlah uang kas awal."
                checked={requireOpeningCash}
                onChange={setRequireOpeningCash}
              />
              <CashierSettingToggle
                label="Izinkan stok negatif"
                description="Izinkan jumlah stok menjadi kurang dari nol."
                checked={allowNegativeStock}
                onChange={setAllowNegativeStock}
              />
              {/* <CashierSettingToggle
                label="Self-order WhatsApp"
                description="Aktifkan self-order melalui WhatsApp untuk toko ini."
                checked={waSelforderEnabled}
                onChange={setWaSelforderEnabled}
              />
              <Field label="Ambang stok rendah" icon={Hash}>
                <input
                  type="number"
                  min={0}
                  value={lowStockThreshold}
                  onChange={(event) =>
                    setLowStockThreshold(
                      Number.isFinite(event.target.valueAsNumber)
                        ? event.target.valueAsNumber
                        : 0,
                    )
                  }
                  className={inputClass(false)}
                />
              </Field> */}
            </div>
          )}
        </SettingsSection>

        {/* ── Receipt customisation ── */}
        <SettingsSection
          title="Struk"
          description="Pesan bagian bawah yang dicetak pada setiap struk."
        >
          <Field label="Pesan terima kasih" icon={MessageSquare}>
            <input
              {...register('thankYouMessage')}
              placeholder="Terima kasih telah berbelanja!"
              className={inputClass(false)}
            />
          </Field>

          {/* Live receipt preview */}
          <div>
            <p className="mb-3 text-sm font-medium text-[var(--muted)]">
              Pratinjau langsung
            </p>
            <div className="mx-auto max-w-[280px] rounded-[12px] border border-dashed border-[var(--border)] bg-[var(--surface-muted)]/50 p-5 font-mono text-[12px]">
              {/* Header */}
              <div className="mb-3 text-center">
                {logoPreview ? (
                  <img
                    src={logoPreview}
                    alt="logo"
                    className="mx-auto mb-2 h-10 object-contain"
                  />
                ) : (
                  <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-accent)] text-[var(--accent)]">
                    <ShoppingCart size={16} />
                  </div>
                )}
                <p className="font-semibold">{watched.name || 'Nama toko'}</p>
                {watched.address && (
                  <p className="mt-0.5 text-[11px] text-[var(--muted)]">
                    {watched.address}
                  </p>
                )}
                {watched.phone && (
                  <p className="text-[11px] text-[var(--muted)]">
                    {watched.phone}
                  </p>
                )}
              </div>

              <div className="my-2 border-t border-dashed border-[var(--border)]" />

              {/* Sample rows */}
              <div className="space-y-1 text-[var(--muted)]">
                <div className="flex justify-between">
                  <span>Caffè Latte</span>
                  <span>Rp 32.000</span>
                </div>
                <div className="flex justify-between">
                  <span>Croissant × 2</span>
                  <span>Rp 36.000</span>
                </div>
              </div>

              <div className="my-2 border-t border-dashed border-[var(--border)]" />

              <div className="space-y-1 text-[var(--muted)]">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>Rp 68.000</span>
                </div>
                <div className="flex justify-between">
                  <span>Pajak ({watched.taxRate ?? 11}%)</span>
                  <span>
                    Rp{' '}
                    {Math.round(
                      68000 * (Number(watched.taxRate ?? 11) / 100),
                    ).toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="flex justify-between font-semibold text-[var(--primary)]">
                  <span>Total</span>
                  <span>
                    Rp{' '}
                    {Math.round(
                      68000 * (1 + Number(watched.taxRate ?? 11) / 100),
                    ).toLocaleString('id-ID')}
                  </span>
                </div>
              </div>

              <div className="my-2 border-t border-dashed border-[var(--border)]" />

              <p className="text-center italic text-[var(--muted)]">
                {watched.thankYouMessage || 'Terima kasih telah berbelanja!'}
              </p>
            </div>
          </div>
        </SettingsSection>

        {/* ── Sticky unsaved-changes bar ── */}
        {isDirty && (
          <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[var(--border)] bg-[var(--card)] px-5 py-3 shadow-[0_4px_16px_rgba(0,0,0,0.14)]">
            <p className="text-sm text-[var(--muted)]">
              Anda memiliki perubahan yang belum disimpan
            </p>
            <div className="flex gap-2">
              <AppButton
                variant="secondary"
                onClick={() => {
                  reset(settings);
                  setLogoPreview(settings.logoUrl);
                }}
              >
                Batalkan
              </AppButton>
              <AppButton variant="primary" type="submit">
                <Save size={14} />
                <span className="ml-2">Simpan</span>
              </AppButton>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-sidebar-border bg-(--card) shadow-[0_0_0.5px_rgba(0,0,0,0.14),0_1px_1px_rgba(0,0,0,0.24)]">
      <div className="border-b border-sidebar-border px-5 py-4">
        <h2 className="text-base font-semibold">{title}</h2>
        {description && (
          <p className="mt-0.5 text-sm text-(--muted)">{description}</p>
        )}
      </div>
      <div className="space-y-4 px-5 py-5">{children}</div>
    </div>
  );
}

function Field({
  label,
  required,
  error,
  hint,
  icon: Icon,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  icon?: React.ComponentType<{ size?: number; className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-[var(--muted)]">
        {Icon && <Icon size={13} />}
        {label}
        {required && <span className="text-[var(--status-danger)]"> *</span>}
      </label>
      {children}
      {hint && !error && <p className="mt-1.5 text-xs">{hint}</p>}
      {error && (
        <p className="mt-1.5 text-xs text-[var(--status-danger)]">{error}</p>
      )}
    </div>
  );
}

function CashierSettingToggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-[12px] border border-[var(--border)] px-4 py-3">
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="block truncate text-sm font-medium">{label}</span>
        <Popover>
          <PopoverTrigger
            type="button"
            className="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[var(--muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/30"
            aria-label={`Informasi: ${label}`}
          >
            <Info size={13} aria-hidden="true" />
          </PopoverTrigger>
          <PopoverContent side="top" className="p-3 text-xs leading-relaxed">
            {description}
          </PopoverContent>
        </Popover>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/30 ${
          checked ? 'bg-[var(--accent)]' : 'bg-[var(--border)]'
        }`}
      >
        <span
          className={`absolute top-1 size-4 rounded-full border border-black/10 bg-white shadow-sm transition-all ${
            checked ? 'left-[19px]' : 'left-1'
          }`}
        />
      </button>
    </div>
  );
}

function inputClass(hasError: boolean) {
  return `w-full rounded-[12px] border bg-[var(--surface-muted)] px-4 py-3 text-sm outline-none transition focus:ring-2 ${
    hasError
      ? 'border-[var(--status-danger)] focus:border-[var(--status-danger)] focus:ring-[var(--status-danger)]/15'
      : 'border-[var(--border)] focus:border-[var(--accent)] focus:ring-[var(--accent)]/15'
  }`;
}

function selectClass() {
  return 'w-full rounded-[12px] bg-[var(--surface-muted)]';
}
