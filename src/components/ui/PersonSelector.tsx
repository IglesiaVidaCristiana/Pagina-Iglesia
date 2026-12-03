import {useEffect, useState} from 'react';
import {Link2, Search, X} from 'lucide-react';
import {supabase} from '@/src/lib/supabase';
import type {PersonLinkCandidate} from '@/src/types/database';

interface PersonSelectorProps {
  selectedPersonId: string | null;
  currentName: string;
  onSelectPerson: (person: PersonLinkCandidate | null) => void;
}

export function PersonSelector({
  selectedPersonId,
  currentName,
  onSelectPerson,
}: PersonSelectorProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PersonLinkCandidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const term = query.trim();
    const timer = window.setTimeout(async () => {
      if (term.length < 2) {
        setResults([]);
        return;
      }
      setSearching(true);
      const {data, error} = await supabase.rpc('search_people_for_linking', {
        p_query: term,
      });
      if (!error && Array.isArray(data)) {
        setResults(data as PersonLinkCandidate[]);
      }
      setSearching(false);
    }, 260);

    return () => window.clearTimeout(timer);
  }, [open, query]);

  if (selectedPersonId) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-gold-500/40 bg-gold-50 px-3.5 py-2.5 text-sm">
        <div className="flex items-center gap-2 min-w-0">
          <Link2 className="w-4 h-4 text-gold-600 shrink-0" />
          <span className="text-slate-800 truncate">
            Vinculado con registro existente: <strong>{currentName}</strong>
          </span>
        </div>
        <button
          type="button"
          onClick={() => onSelectPerson(null)}
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 px-2 py-1 rounded-md hover:bg-white transition-colors shrink-0"
        >
          <X className="w-3.5 h-3.5" />
          Desvincular
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-600">
          ¿Ya visitó o se graduó antes? (opcional)
        </span>
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="text-xs font-semibold text-navy-800 hover:text-navy-950 underline underline-offset-2"
        >
          {open ? 'Ocultar buscador' : 'Vincular con persona existente'}
        </button>
      </div>

      {open && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nombre (mín. 2 letras)..."
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-navy-800/20 focus:border-navy-800"
            />
          </div>

          {searching && (
            <p className="text-xs text-slate-500 px-1">Buscando personas...</p>
          )}

          {!searching && query.trim().length >= 2 && results.length === 0 && (
            <p className="text-xs text-slate-500 px-1">
              Sin coincidencias. Se creará un registro nuevo al guardar.
            </p>
          )}

          {results.length > 0 && (
            <ul className="max-h-44 overflow-y-auto divide-y divide-slate-200/70 bg-white rounded-lg border border-slate-200">
              {results.map((person) => (
                <li key={person.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectPerson(person);
                      setOpen(false);
                      setQuery('');
                    }}
                    className="w-full text-left px-3 py-2.5 hover:bg-navy-50 transition-colors flex items-center justify-between gap-2"
                  >
                    <span className="text-sm font-medium text-slate-900 truncate">
                      {person.full_name}
                    </span>
                    <span className="text-xs text-slate-500 shrink-0">
                      {person.hint}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
