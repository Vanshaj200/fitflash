import { useRef, useState } from 'react';
import { Camera, Upload, Trash2, Sparkles, Edit3, X } from 'lucide-react';
import { GooglePhotosIcon } from './GooglePhotosIcon';
import type { Garment, LayerSlot, Material, Season, StyleProfile } from '../types';

interface Props {
  garments: Garment[];
  styleProfile: StyleProfile;
  isTagging: boolean;
  onUploadFiles: (files: FileList | File[]) => void;
  onSyncGooglePhotos: () => void;
  onUpdateGarment: (garment: Garment) => void;
  onDeleteGarment: (id: string) => void;
  onLoadSample: () => void;
}

const SEASONS: Season[] = ['summer', 'winter', 'spring', 'rainy'];
const LAYER_BADGES: Record<LayerSlot, string> = {
  base_top: 'Top',
  mid_layer: 'Sweater',
  outerwear: 'Jacket',
  bottom: 'Bottom',
  one_piece: 'Outfit',
  footwear: 'Shoes',
};
const LAYERS: { id: LayerSlot; label: string }[] = [
  { id: 'base_top', label: 'Top / Shirt' },
  { id: 'mid_layer', label: 'Sweater / Hoodie' },
  { id: 'outerwear', label: 'Jacket / Coat' },
  { id: 'bottom', label: 'Pants / Skirt' },
  { id: 'one_piece', label: 'Dress / One-Piece' },
  { id: 'footwear', label: 'Shoes' },
];
const MATERIALS: Material[] = [
  'cotton',
  'linen',
  'wool',
  'fleece',
  'denim',
  'leather',
  'synthetic',
  'silk',
];

export function ClosetView({
  garments,
  isTagging,
  onUploadFiles,
  onSyncGooglePhotos,
  onUpdateGarment,
  onDeleteGarment,
  onLoadSample,
}: Props) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [seasonFilter, setSeasonFilter] = useState<'all' | Season>('all');
  const [layerFilter, setLayerFilter] = useState<'all' | 'tops' | 'bottoms' | 'outer' | 'shoes'>('all');
  const [editing, setEditing] = useState<Garment | null>(null);

  const filtered = garments.filter((g) => {
    const seasonOk = seasonFilter === 'all' || g.seasons.includes(seasonFilter);
    if (!seasonOk) return false;
    if (layerFilter === 'all') return true;
    if (layerFilter === 'tops') return g.layer === 'base_top' || g.layer === 'mid_layer' || g.layer === 'one_piece';
    if (layerFilter === 'bottoms') return g.layer === 'bottom';
    if (layerFilter === 'outer') return g.layer === 'outerwear';
    return g.layer === 'footwear';
  });

  const toggleSeasonOnEdit = (s: Season) => {
    if (!editing) return;
    const exists = editing.seasons.includes(s);
    const next = exists ? editing.seasons.filter((x) => x !== s) : [...editing.seasons, s];
    setEditing({ ...editing, seasons: next.length > 0 ? next : [s] });
  };

  return (
    <div className="space-y-4">
      {/* Friendly Upload Card */}
      <div className="rounded-3xl border border-stone-200 bg-white p-4 space-y-3 shadow-xs">
        <div>
          <h2 className="text-base font-bold text-stone-900">My Closet ({garments.length} items)</h2>
          <p className="text-xs text-stone-500">
            Take a picture or pick photos—each item is named and sorted automatically.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            onClick={() => cameraRef.current?.click()}
            disabled={isTagging}
            className="flex items-center justify-center gap-1.5 rounded-2xl bg-[#D95D39] hover:bg-[#c54f2d] active:scale-95 disabled:opacity-60 py-3 px-2 text-xs font-bold text-white shadow-xs transition"
          >
            <Camera className="w-4 h-4 shrink-0" />
            {isTagging ? 'Saving...' : 'Camera'}
          </button>

          <button
            onClick={() => galleryRef.current?.click()}
            disabled={isTagging}
            className="flex items-center justify-center gap-1.5 rounded-2xl bg-stone-900 hover:bg-stone-800 active:scale-95 disabled:opacity-60 py-3 px-2 text-xs font-bold text-white transition"
          >
            <Upload className="w-4 h-4 shrink-0" />
            Gallery
          </button>

          <button
            onClick={onSyncGooglePhotos}
            disabled={isTagging}
            className="flex items-center justify-center gap-1.5 rounded-2xl bg-stone-100 hover:bg-stone-200 border border-stone-200 active:scale-95 disabled:opacity-60 py-3 px-2 text-xs font-bold text-stone-800 transition"
          >
            <GooglePhotosIcon className="w-4 h-4 shrink-0" />
            Photos
          </button>
        </div>

        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) onUploadFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={galleryRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) onUploadFiles(e.target.files);
            e.target.value = '';
          }}
        />

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {(['all', ...SEASONS] as const).map((s) => (
              <button
                key={s}
                onClick={() => setSeasonFilter(s)}
                className={`px-3 py-1 rounded-full text-xs font-semibold capitalize shrink-0 transition ${
                  seasonFilter === s
                    ? 'bg-stone-900 text-white'
                    : 'bg-stone-100 text-stone-600'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          <button
            onClick={onLoadSample}
            className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[#D95D39] hover:underline"
          >
            <Sparkles className="w-3.5 h-3.5" />
            + Samples
          </button>
        </div>

        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'all', label: 'All Items' },
              { id: 'tops', label: 'Tops' },
              { id: 'bottoms', label: 'Bottoms' },
              { id: 'outer', label: 'Jackets' },
              { id: 'shoes', label: 'Shoes' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              onClick={() => setLayerFilter(f.id)}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold shrink-0 transition ${
                layerFilter === f.id
                  ? 'bg-orange-100 text-[#B84523] border border-orange-200'
                  : 'bg-stone-50 text-stone-600 border border-stone-200/80'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Garment Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {filtered.map((g) => (
          <div
            key={g.id}
            className="rounded-3xl border border-stone-200 bg-white overflow-hidden flex flex-col shadow-xs"
          >
            <div className="relative aspect-square bg-stone-100">
              <img src={g.imageDataUrl} alt={g.name} className="w-full h-full object-cover" />
              <span
                className="absolute top-2.5 left-2.5 w-4 h-4 rounded-full border-2 border-white shadow"
                style={{ backgroundColor: g.colorHex }}
                title={g.colorName}
              />
              <span className="absolute top-2.5 right-2.5 rounded-full bg-white/90 backdrop-blur-xs border border-stone-200/80 px-2 py-0.5 text-[10px] font-bold text-stone-800 shadow-2xs">
                {LAYER_BADGES[g.layer]}
              </span>
            </div>

            <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
              <div>
                <div className="text-xs font-bold text-stone-900 line-clamp-2">{g.name}</div>
                <div className="text-[11px] text-stone-500 capitalize mt-0.5">
                  {g.material} · {g.colorName}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1.5 border-t border-stone-100">
                <div className="flex flex-wrap gap-1">
                  {g.seasons.slice(0, 2).map((s) => (
                    <span
                      key={s}
                      className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium capitalize text-stone-600"
                    >
                      {s}
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setEditing(g)}
                    aria-label="Edit garment"
                    className="p-1.5 text-stone-400 hover:text-stone-800"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => onDeleteGarment(g.id)}
                    aria-label="Delete garment"
                    className="p-1.5 text-stone-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Friendly Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-5 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-stone-900">Edit Item Details</h3>
              <button onClick={() => setEditing(null)} className="p-1 text-stone-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold text-stone-600">Name</span>
                <input
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full rounded-2xl bg-stone-50 border border-stone-200 px-3.5 py-2.5 text-sm text-stone-900"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="font-semibold text-stone-600">Type</span>
                  <select
                    value={editing.layer}
                    onChange={(e) => setEditing({ ...editing, layer: e.target.value as LayerSlot })}
                    className="w-full rounded-2xl bg-stone-50 border border-stone-200 px-3 py-2.5 text-sm text-stone-900"
                  >
                    {LAYERS.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-stone-600">Fabric</span>
                  <select
                    value={editing.material}
                    onChange={(e) =>
                      setEditing({ ...editing, material: e.target.value as Material })
                    }
                    className="w-full rounded-2xl bg-stone-50 border border-stone-200 px-3 py-2.5 text-sm text-stone-900"
                  >
                    {MATERIALS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-1">
                <span className="font-semibold text-stone-600">Best Seasons</span>
                <div className="flex flex-wrap gap-1.5">
                  {SEASONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => toggleSeasonOnEdit(s)}
                      className={`px-3 py-1.5 rounded-xl font-semibold capitalize ${
                        editing.seasons.includes(s)
                          ? 'bg-stone-900 text-white'
                          : 'bg-stone-100 text-stone-600'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  checked={editing.waterResistant}
                  onChange={(e) => setEditing({ ...editing, waterResistant: e.target.checked })}
                  className="w-4 h-4 accent-[#D95D39]"
                />
                <span className="text-sm text-stone-700">Good for rainy days</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setEditing(null)}
                className="rounded-2xl bg-stone-100 px-4 py-2.5 text-xs font-semibold text-stone-700"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  onUpdateGarment({ ...editing, taggedBy: 'manual' });
                  setEditing(null);
                }}
                className="rounded-2xl bg-[#D95D39] px-5 py-2.5 text-xs font-bold text-white"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
