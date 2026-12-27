import L from 'leaflet';

/** 확대 단계별 표지판 크기(px). pole이 0이면 표지판만 그립니다. */
export function stopStyle(zoom) {
  if (zoom >= 17) return { sign: 20, pole: 11 };
  if (zoom >= 16) return { sign: 17, pole: 8 };
  if (zoom >= 15) return { sign: 12, pole: 5 };
  return { sign: 7, pole: 0 };
}

const COLORS = {
  light: { sign: '#123a63', glyph: '#ffffff', edge: '#ffffff', pole: '#123a63' },
  dark: { sign: '#9fd0ff', glyph: '#0d1a29', edge: '#0d1a29', pole: '#d4e8ff' },
};
const GLYPH_MIN = 12;

/**
 * 정류장 표지판. 수가 많아 DOM 대신 지도 캔버스에 직접 그립니다.
 * 기둥 끝이 정류장의 실제 위치입니다.
 */
export const StopMarker = L.CircleMarker.extend({
  initialize(latlng, { sign, pole, dark, hidden, ...options }) {
    // radius는 다시 그릴 영역의 크기로만 쓰입니다.
    L.CircleMarker.prototype.initialize.call(this, latlng, { ...options, radius: sign + pole + 3 });
    Object.assign(this, { sign, pole, hidden, colors: COLORS[dark ? 'dark' : 'light'] });
  },
  /** 표지판 중심에서 기둥 끝까지 이은 선과의 거리 */
  _reach(point) {
    const center = this._point.subtract([0, this.pole ? this.pole + this.sign / 2 : 0]);
    const y = Math.min(this._point.y, Math.max(center.y, point.y));
    return Math.hypot(point.x - this._point.x, point.y - y);
  },
  /** 길 양쪽 정류장처럼 겹쳐 있으면, 나중에 그린 것이 아니라 가장 가까운 것만 선택됩니다. */
  _containsPoint(point) {
    const reach = this._reach(point);
    return reach <= this.sign / 2 + this._renderer.options.tolerance
      && !Object.values(this._renderer._layers).some((other) => other !== this && other instanceof StopMarker && other._reach(point) < reach);
  },
  _updatePath() {
    const renderer = this._renderer;
    // 선택된 정류장은 금색 표지판이 대신하므로 클릭만 받습니다.
    if (!renderer._drawing || this._empty() || this.hidden) return;
    const { sign, pole, colors } = this;
    const { x, y } = this._point;
    const left = x - sign / 2;
    const top = pole ? y - pole - sign : y - sign / 2;
    const ctx = renderer._ctx;
    ctx.save();
    ctx.lineJoin = 'round';
    if (pole) {
      for (const [color, width] of [[colors.edge, 4], [colors.pole, 2]]) {
        ctx.beginPath();
        ctx.moveTo(x, top + sign);
        ctx.lineTo(x, y);
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
      }
    }
    ctx.beginPath();
    ctx.roundRect(left, top, sign, sign, sign * 0.24);
    ctx.strokeStyle = colors.edge;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = colors.sign;
    ctx.fill();
    if (sign >= GLYPH_MIN) drawBus(ctx, left, top, sign / 20, colors);
    ctx.restore();
  },
});

/** 20×20 기준의 정면 버스 그림 */
function drawBus(ctx, left, top, scale, { glyph, sign }) {
  const box = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(left + x * scale, top + y * scale, w * scale, h * scale, r * scale); ctx.fill(); };
  ctx.fillStyle = glyph;
  box(4.5, 3.5, 11, 11.5, 2);
  box(5.5, 14, 2.6, 3, 0.8);
  box(11.9, 14, 2.6, 3, 0.8);
  ctx.fillStyle = sign;
  box(6, 5.5, 8, 4.5, 0.8);
  box(6, 11.6, 2, 1.6, 0.8);
  box(12, 11.6, 2, 1.6, 0.8);
}

/** 선택한 정류장: 같은 모양을 크고 금색으로 */
export const selectedStopIcon = () => L.divIcon({
  className: 'stop-selected', iconSize: [32, 48], iconAnchor: [16, 46],
  html: '<svg viewBox="0 0 32 48" width="32" height="48" aria-hidden="true"><path d="M16 30v15" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M16 30v15" stroke="#14202e" stroke-width="3" stroke-linecap="round"/><rect x="2" y="2" width="28" height="28" rx="7" fill="#f2b632" stroke="#14202e" stroke-width="2.5"/><g fill="#14202e"><rect x="8.5" y="7" width="15" height="16" rx="3"/><rect x="10" y="21" width="3.6" height="4.4" rx="1"/><rect x="18.4" y="21" width="3.6" height="4.4" rx="1"/></g><g fill="#f2b632"><rect x="10.6" y="9.8" width="10.8" height="6" rx="1"/><circle cx="12" cy="19.4" r="1.3"/><circle cx="20" cy="19.4" r="1.3"/></g></svg>',
});
