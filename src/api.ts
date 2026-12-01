// Small client for the Worker API (/api/*). Every reply is JSON with { ok, error? }.
export type ApiResult<T> = ({ ok: true } & T) | { ok: false; error: string };

export async function api<T = Record<string, never>>(path: string, init: { method?: string; body?: unknown } = {}): Promise<ApiResult<T>> {
  try {
    const res = await fetch('/api' + path, {
      method: init.method ?? (init.body ? 'POST' : 'GET'),
      headers: init.body ? { 'content-type': 'application/json' } : undefined,
      body: init.body ? JSON.stringify(init.body) : undefined,
      credentials: 'same-origin',
    });
    const data = await res.json().catch(() => null);
    if (data && typeof data === 'object') return data as ApiResult<T>;
    return { ok: false, error: 'تعذّر الاتصال بالمتجر. جرّب مرة ثانية.' };
  } catch {
    return { ok: false, error: 'ما في اتصال بالإنترنت. تأكد من الشبكة وجرّب مرة ثانية.' };
  }
}

export type Customer = { name: string; phone: string; email: string; hasPassword: boolean; google: boolean };
export type Address = { id: number; label: string | null; city: string; address: string };
export type OrderStatus = 'new' | 'preparing' | 'out' | 'done' | 'cancelled';
export type OrderItem = { id: string; key: string; name: string; size: string; qty: number; price: number };
export type ShopConfig = { accepting: boolean; googleClientId: string; cities: string[]; pickupSlots: string[] };

export const statusLabel: Record<OrderStatus, { ar: string; en: string }> = {
  new: { ar: 'وصل الطلب', en: 'Received' },
  preparing: { ar: 'قيد التجهيز', en: 'Being prepared' },
  out: { ar: 'بالطريق / جاهز', en: 'On the way / ready' },
  done: { ar: 'تم التسليم', en: 'Delivered' },
  cancelled: { ar: 'ملغي', en: 'Cancelled' },
};
