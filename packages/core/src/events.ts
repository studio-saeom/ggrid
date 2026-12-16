import type { GridEventMap, GridEventName, GridEventHandler, Unsubscribe } from './types';

/**
 * 아주 작은 이벤트 버스.
 *
 * 왜 직접 만드나: 그리드는 스크롤 한 번에 이벤트가 수십 번 튄다. 범용 emitter 의
 * 배열 복사·에러 래핑이 그대로 비용이 된다. 여기서는 **핸들러 하나가 던져도 나머지는
 * 계속 돌게** 하고, 그 외엔 아무것도 하지 않는다.
 */
export class EventBus<T = any> {
  private map = new Map<string, Set<Function>>();
  private onError?: (e: unknown, event: string) => void;

  constructor(onError?: (e: unknown, event: string) => void) {
    this.onError = onError;
  }

  on<K extends GridEventName>(event: K, handler: GridEventHandler<K, T>): Unsubscribe {
    let set = this.map.get(event);
    if (!set) this.map.set(event, (set = new Set()));
    set.add(handler as Function);
    return () => { set!.delete(handler as Function); };
  }

  once<K extends GridEventName>(event: K, handler: GridEventHandler<K, T>): Unsubscribe {
    const off = this.on(event, ((p: any) => { off(); (handler as any)(p); }) as any);
    return off;
  }

  emit<K extends GridEventName>(event: K, payload: GridEventMap<T>[K]): void {
    const set = this.map.get(event);
    if (!set || set.size === 0) return;
    // 핸들러 안에서 off() 를 부르는 일이 잦다 → 돌기 전에 복사한다
    for (const h of Array.from(set)) {
      try {
        (h as Function)(payload);
      } catch (e) {
        if (this.onError) this.onError(e, event);
        else console.error(`[ggrid] '${event}' 처리 중 오류:`, e);
      }
    }
  }

  hasListeners(event: GridEventName): boolean {
    const s = this.map.get(event);
    return !!s && s.size > 0;
  }

  clear(): void { this.map.clear(); }
}
