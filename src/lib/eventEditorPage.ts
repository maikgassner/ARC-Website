// Page script of /admin/events/new and /admin/events/edit?id=<event id>.
// The form itself: lib/eventForm.ts. A new event is created with
// admin_import_event (source 'admin'), then opens as an edit. An event in
// Arc is changed with an update (RLS: only its organiser) and deleted with
// admin_delete_event (any event, 0136).
import type { SupabaseClient } from '@supabase/supabase-js';
import { initAdmin, errorText, toast, type Env } from './admin';
import { pageHeader, button, emptyState, loadingState, errorState } from './adminUi';
import { eventEditor } from './eventForm';
import {
  loadEventPlaces, loadEvent, draftOfEvent, emptyDraft, eventsUrl, editEventUrl, setGeocoder, type Place,
} from './events';
import { eventsDemoClient, demoGeocoder } from './eventsDemo';

const root = document.querySelector('[data-editor]') as HTMLElement;
let sb: SupabaseClient;
let env: Env = 'prod';
let places: Place[] = [];
let ed: { dirty: () => boolean; discard: () => void } | null = null;

const isEdit = location.pathname.replace(/\/$/, '').endsWith('/edit');

function showMissing() {
  document.title = 'Event not found · Arc admin';
  root.replaceChildren(
    pageHeader({ title: 'Event not found', back: { href: eventsUrl(), label: 'Events' } }),
    emptyState({ title: 'This event is not in Arc', text: 'It may have been deleted, or it is private. Find it in the list.', action: button({ label: 'All events', kind: 'secondary', href: eventsUrl() }) }));
}

async function open(id: string | null, flash?: string) {
  root.replaceChildren(loadingState(6));
  const [placesRes, user] = await Promise.all([loadEventPlaces(sb), sb.auth.getUser()]);
  if ('error' in placesRes) {
    root.replaceChildren(errorState({ message: errorText(placesRes.error), onRetry: () => void open(id) }));
    return;
  }
  places = placesRes;
  const myId = user.data.user?.id ?? '';
  let draft = emptyDraft();
  if (id) {
    const row = await loadEvent(sb, id);
    if (row && 'error' in row) { root.replaceChildren(errorState({ message: errorText(row.error), onRetry: () => void open(id) })); return; }
    if (!row) { showMissing(); return; }
    draft = draftOfEvent(row, places, env, myId);
  }
  ed?.discard();
  const editor = eventEditor({ sb, env, places }, draft, {
    mode: id ? 'edit' : 'new',
    back: { href: eventsUrl(), label: 'Events' },
    onLeave: () => { ed = null; location.href = eventsUrl(); },
    onSaved: ({ id: savedId, note }) => {
      ed = null;
      const msg = `${id ? 'Saved' : 'Created'}: ${draft.title.trim()}${note ? `. ${note}` : ''}`;
      // A new event opens as an edit, so a second save changes it.
      if (savedId) {
        if (!id) history.replaceState(null, '', editEventUrl(savedId));
        void open(savedId, msg);
      } else location.href = eventsUrl();
    },
    onDelete: async () => {
      if (!confirm(`Delete "${draft.title}" from Arc? People who said they are going lose it too.`)) return;
      const { error } = await sb.rpc('admin_delete_event', { p_id: id });
      if (error) { toast(`Not deleted: ${errorText(error.message)}`); return; }
      ed = null;
      location.href = eventsUrl();
    },
  });
  ed = editor;
  root.replaceChildren(editor.node);
  window.scrollTo({ top: 0 });
  if (flash) toast(flash);
}

window.addEventListener('beforeunload', (e) => { if (ed?.dirty()) e.preventDefault(); });

// Env switch, Refresh and Sign out ask first (canLeave): on Cancel the
// page keeps its database, its client and the changes.
initAdmin((client, e) => {
  sb = client; env = e;
  const params = new URLSearchParams(location.search);
  if (import.meta.env.DEV && params.has('demo')) setGeocoder(demoGeocoder);
  const id = params.get('id');
  if (isEdit && !id) { location.replace(eventsUrl()); return; }
  // Dev preview of "Start from a link" (two events found): &fill
  return open(isEdit ? id : null).then(() => {
    if (!import.meta.env.DEV || !params.has('demo') || !params.has('fill')) return;
    const link = root.querySelector<HTMLInputElement>('.ef-rail input[type="url"]');
    if (link) { link.value = 'https://example.com/events'; root.querySelector<HTMLButtonElement>('.ef-rail .a-btn.primary')?.click(); }
  });
}, import.meta.env.DEV ? eventsDemoClient : undefined, {
  canLeave: () => !ed?.dirty() || confirm('Discard your changes?'),
});
