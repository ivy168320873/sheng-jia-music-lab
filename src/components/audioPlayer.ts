import { formatDuration } from '../core/format';
import { getMediaBlob } from '../core/mediaDb';

let activeAudio: HTMLAudioElement | null = null;
let activeUrl: string | null = null;
let activeTrackId: string | null = null;
let rafId: number | null = null;

export function stopActiveAudio(): void {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.src = '';
    activeAudio = null;
  }
  if (activeUrl) {
    URL.revokeObjectURL(activeUrl);
    activeUrl = null;
  }
  activeTrackId = null;
}

function updatePlayerDom(container: HTMLElement, audio: HTMLAudioElement): void {
  const playBtn = container.querySelector<HTMLButtonElement>('[data-player-toggle]');
  const timeEl = container.querySelector<HTMLElement>('[data-player-time]');
  const bars = container.querySelectorAll<HTMLElement>('.wf-bar');
  const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
  const cur = audio.currentTime || 0;
  const ratio = dur > 0 ? cur / dur : 0;

  if (playBtn) {
    playBtn.textContent = audio.paused ? '▶' : '❚❚';
    playBtn.setAttribute('aria-label', audio.paused ? '播放' : '暫停');
  }
  if (timeEl) {
    timeEl.textContent = `${formatDuration(cur)} / ${formatDuration(dur)}`;
  }
  const activeCount = Math.floor(ratio * bars.length);
  bars.forEach((bar, i) => {
    bar.classList.toggle('played', i <= activeCount && cur > 0);
  });
}

export async function mountAudioPlayer(container: HTMLElement, trackId: string): Promise<void> {
  if (activeTrackId && activeTrackId !== trackId) {
    stopActiveAudio();
  }
  const media = await getMediaBlob(trackId, 'audio');
  if (!media) return;

  const playBtn = container.querySelector<HTMLButtonElement>('[data-player-toggle]');
  const wfTrack = container.querySelector<HTMLElement>('[data-player-waveform]');
  if (!playBtn || !wfTrack) return;

  const ensureAudio = (): HTMLAudioElement => {
    if (activeAudio && activeTrackId === trackId) return activeAudio;
    stopActiveAudio();
    activeUrl = URL.createObjectURL(media.blob);
    activeAudio = new Audio(activeUrl);
    activeTrackId = trackId;
    activeAudio.addEventListener('ended', () => {
      if (activeAudio) updatePlayerDom(container, activeAudio);
    });
    activeAudio.addEventListener('loadedmetadata', () => {
      if (activeAudio) updatePlayerDom(container, activeAudio);
    });
    return activeAudio;
  };

  const tick = () => {
    if (!activeAudio || activeTrackId !== trackId || !document.body.contains(container)) {
      rafId = null;
      return;
    }
    updatePlayerDom(container, activeAudio);
    if (!activeAudio.paused) {
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = null;
    }
  };

  playBtn.onclick = async () => {
    const audio = ensureAudio();
    if (audio.paused) {
      try {
        await audio.play();
        updatePlayerDom(container, audio);
        if (rafId === null) rafId = requestAnimationFrame(tick);
      } catch {
        // Autoplay or decode issue
      }
    } else {
      audio.pause();
      updatePlayerDom(container, audio);
    }
  };

  wfTrack.onclick = (e: MouseEvent) => {
    const audio = ensureAudio();
    const rect = wfTrack.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = ratio * audio.duration;
      updatePlayerDom(container, audio);
    }
  };
}
