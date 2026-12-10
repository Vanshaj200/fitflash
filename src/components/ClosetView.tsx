import { useRef, useState } from 'react';
import { Camera, Upload, Trash2, Sparkles, Edit3, X } from 'lucide-react';
import type { Garment, LayerSlot, Material, Season, StyleProfile } from '../types';

interface Props {
  garments: Garment[];
  styleProfile: StyleProfile;
  isTagging: boolean;
  onUploadFiles: (files: FileList) => void;
  onUpdateGarment: (garment: Garment) => void;
  onDeleteGarment: (id: string) => void;
  onLoadSample: () => void;
}

const SEASONS: Season[] = ['summer', 'winter', 'spring', 'rainy'];
const LAYERS: { id: LayerSlot; label: string }[] = [
  { id: 'base_top', label: 'Base Top' },
  { id: 'mid_layer', label: 'Mid Layer' },
  { id: 'outerwear', label: 'Outerwear' },
  { id: 'bottom', label: 'Bottom' },
  { id: 'one_piece', label: 'One-Piece' },
  { id: 'footwear', label: 'Footwear' },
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
  onUpdateGarment,
  onDeleteGarment,
  onLoadSample,
}: Props) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [seasonFilter, setSeasonFilter] = useState<'all' | Season>('all');
  const [editing, setEditing] = useState<Garment | null>(null);

  const filtered =
    seasonFilter === 'all'
      ? garments
      : garments.filter((g) => g.seasons.includes(seasonFilter));

  const toggleSeasonOnEdit = (s: Season) => {
    if (!editing) return;
    const exists = editing.seasons.includes(s);
    const next = exists
      ? editing.seasons.filter((x) => x !== s)
      : [...editing.seasons, s];
    setEditing({ ...editing, seasons: next.length > 0 ? next : [s] });
  };

  return (
    <div className="space-y-4">
      {/* Upload Action Bar */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">My Wardrobe ({garments.length})</h2>
            <p className="text-xs text-slate-400">
              Photos stay on-device; AI tags color, material &amp; 4 seasons in milliseconds.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => cameraRef.current?.click()}
            disabled={isTagging}
            className="flex items-center justify-center gap-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 active:scale-95 disabled:opacity-60 py-2.5 px-3 text-xs font-semibold text-white transition"
          >
            <Camera className="w-4 h-4" />
            {isTagging ? 'Tagging...' : 'Snap Photo'}
          </button>

          <button
            onClick={() => galleryRef.current?.click()}
            disabled={isTagging}
            className="flex items-center justify-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 disabled:opacity-60 py-2.5 px-3 text-xs font-semibold text-slate-100 transition"
          >
            <Upload className="w-4 h-4" />
            Batch Upload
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

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {(['all', ...SEASONS] as const).map((s) => (
              <button
                key={s}
                onClick={() => setSeasonFilter(s)}
                className={`px-2.5 py-1 rounded-full text-xs capitalize shrink-0 transition ${
                  seasonFilter === s
                    ? 'bg-indigo-500 text-white font-medium'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          <button
            onClick={onLoadSample}
            className="shrink-0 inline-flex items-center gap-1 text-xs text-cyan-300 hover:text-cyan-200"
          >
            <Sparkles className="w-3.5 h-3.5" />
            + Samples
          </button>
        </div>
      </div>

      {/* Garment Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {filtered.map((g) => (
          <div
            key={g.id}
            className="rounded-2xl border border-slate-800 bg-slate-900/90 overflow-hidden flex flex-col"
          >
            <div className="relative aspect-square bg-slate-950">
              <img src={g.imageDataUrl} alt={g.name} className="w-full h-full object-cover" />
              <span
                className="absolute top-2 left-2 w-4 h-4 rounded-full border border-white/40 shadow"
                style={{ backgroundColor: g.colorHex }}
                title={g.colorName}
              />
              {typeof g.tagLatencyMs === 'number' && g.tagLatencyMs > 0 && (
                <span className="absolute bottom-1.5 right-1.5 rounded bg-slate-950/80 px-1.5 py-0.5 text-[10px] font-mono text-emerald-300">
                  {g.tagLatencyMs} ms
                </span>
              )}
            </div>

            <div className="p-2.5 space-y-1.5 flex-1 flex flex-col justify-between">
              <div>
                <div className="text-xs font-semibold text-slate-100 line-clamp-2">{g.name}</div>
                <div className="text-[11px] text-slate-400 capitalize mt-0.5">
                  {g.layer.replace('_', ' ')} · {g.material}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-slate-800/80">
                <div className="flex flex-wrap gap-1">
                  {g.seasons.slice(0, 2).map((s) => (
                    <span
                      key={s}
                      className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] capitalize text-slate-300"
                    >
                      {s}
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setEditing(g)}
                    aria-label="Edit garment"
                    className="p-1 text-slate-400 hover:text-indigo-300"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => onDeleteGarment(g.id)}
                    aria-label="Delete garment"
                    className="p-1 text-slate-400 hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Quick Edit Sheet */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">Edit Garment Tags</h3>
              <button onClick={() => setEditing(null)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <label className="block space-y-1">
                <span className="text-slate-400">Name</span>
                <input
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-slate-400">Layer</span>
                  <select
                    value={editing.layer}
                    onChange={(e) => setEditing({ ...editing, layer: e.target.value as LayerSlot })}
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-2 text-slate-100"
                  >
                    {LAYERS.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-slate-400">Material</span>
                  <select
                    value={editing.material}
                    onChange={(e) =>
                      setEditing({ ...editing, material: e.target.value as Material })
                    }
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-2 text-slate-100"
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
                <span className="text-slate-400">Seasons</span>
                <div className="flex flex-wrap gap-1.5">
                  {SEASONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => toggleSeasonOnEdit(s)}
                      className={`px-2.5 py-1 rounded-lg capitalize ${
                        editing.seasons.includes(s)
                          ? 'bg-indigo-500 text-white'
                          : 'bg-slate-800 text-slate-400'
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
                  className="accent-indigo-500"
                />
                <span className="text-slate-300">Water-resistant (good for rainy weather)</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setEditing(null)}
                className="rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-300"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  onUpdateGarment({ ...editing, taggedBy: 'manual' });
                  setEditing(null);
                }}
                className="rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white"
              >
                Save Tags
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
