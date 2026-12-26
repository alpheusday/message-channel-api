import type { MessagePortEventType } from "#/@types/port";

type MessagePortEventListenerEntry = {
    callback: EventListenerOrEventListenerObject;
    capture: boolean;
    once: boolean;
};

type MessagePortEventListenerOptions = {
    capture: boolean;
    once: boolean;
};

const getMessagePortEventListenerOptions = (
    options?: boolean | AddEventListenerOptions,
): MessagePortEventListenerOptions => {
    if (typeof options === "boolean") {
        return {
            capture: options,
            once: false,
        };
    }

    return {
        capture: options?.capture === true,
        once: options?.once === true,
    };
};

const invokeMessagePortEventListener = (
    currentTarget: EventTarget,
    callback: EventListenerOrEventListenerObject,
    event: Event,
): void => {
    if (typeof callback === "function") {
        callback.call(currentTarget, event);
        return;
    }

    callback.handleEvent(event);
};

class MessagePortEvent implements Event {
    private currentEventTarget: EventTarget | null = null;
    private defaultPreventedState: boolean = false;
    private immediatePropagationStoppedState: boolean = false;
    private targetEventTarget: EventTarget | null = null;

    public readonly AT_TARGET = 2 as const;
    public readonly BUBBLING_PHASE = 3 as const;
    public readonly CAPTURING_PHASE = 1 as const;
    public readonly NONE = 0 as const;
    public readonly bubbles: boolean = false;
    public readonly cancelable: boolean = false;
    public readonly composed: boolean = false;
    public readonly isTrusted: boolean = false;
    public readonly timeStamp: number = Date.now();
    public cancelBubble: boolean = false;
    public returnValue: boolean = true;
    public type: string;

    public constructor(type: string) {
        this.type = type;
    }

    public get currentTarget(): EventTarget | null {
        return this.currentEventTarget;
    }

    public get defaultPrevented(): boolean {
        return this.defaultPreventedState;
    }

    public get eventPhase(): number {
        return this.targetEventTarget === null ? this.NONE : this.AT_TARGET;
    }

    public get immediatePropagationStopped(): boolean {
        return this.immediatePropagationStoppedState;
    }

    public get srcElement(): EventTarget | null {
        return this.targetEventTarget;
    }

    public get target(): EventTarget | null {
        return this.targetEventTarget;
    }

    public clearCurrentTarget(): void {
        this.currentEventTarget = null;
    }

    public composedPath(): EventTarget[] {
        if (this.targetEventTarget === null) {
            return [];
        }

        return [this.targetEventTarget];
    }

    public initEvent(
        type: string,
        _bubbles?: boolean,
        _cancelable?: boolean,
    ): void {
        if (this.targetEventTarget !== null) {
            return;
        }

        this.type = type;
    }

    public preventDefault(): void {
        this.defaultPreventedState = true;
        this.returnValue = false;
    }

    public setCurrentTarget(currentTarget: EventTarget): void {
        this.currentEventTarget = currentTarget;

        this.targetEventTarget ??= currentTarget;
    }

    public stopImmediatePropagation(): void {
        this.immediatePropagationStoppedState = true;
        this.stopPropagation();
    }

    public stopPropagation(): void {
        this.cancelBubble = true;
    }
}

class MessagePortEventTarget implements EventTarget {
    private readonly listeners: Map<string, MessagePortEventListenerEntry[]> =
        new Map<string, MessagePortEventListenerEntry[]>();

    public addEventListener(
        type: string,
        callback: EventListenerOrEventListenerObject | null,
        options?: boolean | AddEventListenerOptions,
    ): void {
        if (callback === null) {
            return;
        }

        const normalizedOptions: MessagePortEventListenerOptions =
            getMessagePortEventListenerOptions(options);
        const listeners: MessagePortEventListenerEntry[] | undefined =
            this.listeners.get(type);

        if (typeof listeners === "undefined") {
            this.listeners.set(type, [
                {
                    callback,
                    capture: normalizedOptions.capture,
                    once: normalizedOptions.once,
                },
            ]);
            return;
        }

        for (const listener of listeners) {
            if (
                listener.callback === callback &&
                listener.capture === normalizedOptions.capture
            ) {
                return;
            }
        }

        listeners.push({
            callback,
            capture: normalizedOptions.capture,
            once: normalizedOptions.once,
        });
    }

    public dispatchEvent(event: Event): boolean {
        const listeners: MessagePortEventListenerEntry[] | undefined =
            this.listeners.get(event.type);

        if (event instanceof MessagePortEvent) {
            event.setCurrentTarget(this);
        }

        if (typeof listeners !== "undefined") {
            const currentListeners: MessagePortEventListenerEntry[] =
                listeners.slice(0);

            for (const listener of currentListeners) {
                if (listener.once) {
                    this.removeEventListener(
                        event.type,
                        listener.callback,
                        listener.capture,
                    );
                }

                invokeMessagePortEventListener(this, listener.callback, event);

                if (
                    event instanceof MessagePortEvent &&
                    event.immediatePropagationStopped
                ) {
                    break;
                }
            }
        }

        if (event instanceof MessagePortEvent) {
            event.clearCurrentTarget();
        }

        return !event.defaultPrevented;
    }

    public removeEventListener(
        type: string,
        callback: EventListenerOrEventListenerObject | null,
        options?: boolean | EventListenerOptions,
    ): void {
        if (callback === null) {
            return;
        }

        const capture: boolean =
            typeof options === "boolean" ? options : options?.capture === true;
        const listeners: MessagePortEventListenerEntry[] | undefined =
            this.listeners.get(type);

        if (typeof listeners === "undefined") {
            return;
        }

        for (let index: number = 0; index < listeners.length; index += 1) {
            const listener: MessagePortEventListenerEntry | undefined =
                listeners[index];

            if (typeof listener === "undefined") {
                continue;
            }

            if (
                listener.callback === callback &&
                listener.capture === capture
            ) {
                listeners.splice(index, 1);

                if (listeners.length === 0) {
                    this.listeners.delete(type);
                }

                return;
            }
        }
    }
}

class MessagePortMessageEvent<TData = unknown>
    extends MessagePortEvent
    implements MessageEvent<TData>
{
    public data: TData;
    public lastEventId: string = "";
    public origin: string = "";
    public ports: MessagePort[] = [];
    public source: MessageEventSource | null = null;

    public constructor(type: MessagePortEventType, data: TData) {
        super(type);

        this.data = data;
    }

    public initMessageEvent(
        type: string,
        _bubbles?: boolean,
        _cancelable?: boolean,
        data?: TData,
        origin?: string,
        lastEventId?: string,
        source?: MessageEventSource | null,
        ports?: MessagePort[],
    ): void {
        if (this.target !== null) {
            return;
        }

        this.type = type;

        if (typeof data !== "undefined") {
            this.data = data;
        }

        this.origin = typeof origin === "undefined" ? "" : origin;
        this.lastEventId =
            typeof lastEventId === "undefined" ? "" : lastEventId;
        this.source = typeof source === "undefined" ? null : source;
        this.ports = typeof ports === "undefined" ? [] : ports;
    }
}

const createPortEvent = (type: string): Event => {
    return new MessagePortEvent(type);
};

const createMessageEvent = (
    type: MessagePortEventType,
    data: unknown,
): MessageEvent<unknown> => {
    return new MessagePortMessageEvent(type, data);
};

export { createMessageEvent, createPortEvent, MessagePortEventTarget };
