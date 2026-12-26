import type {
    FallbackCloneContext,
    TypedArray,
    TypedArrayConstructor,
} from "#/@types/port";

const createDataCloneError = (message: string): Error => {
    if (typeof DOMException === "function") {
        return new DOMException(message, "DataCloneError");
    }

    const error: Error = new Error(message);

    error.name = "DataCloneError";

    return error;
};

const normalizeStructuredSerializeOptions = (
    transferOrOptions?: StructuredSerializeOptions | Transferable[],
): StructuredSerializeOptions | undefined => {
    if (typeof transferOrOptions === "undefined") return void 0;

    if (Array.isArray(transferOrOptions)) {
        return {
            transfer: transferOrOptions,
        };
    }

    return transferOrOptions;
};

const isSharedArrayBuffer = (value: object): value is SharedArrayBuffer => {
    return (
        typeof SharedArrayBuffer !== "undefined" &&
        value instanceof SharedArrayBuffer
    );
};

const isTypedArray = (value: ArrayBufferView): value is TypedArray =>
    !(value instanceof DataView);

const cloneFallbackValue = (
    value: unknown,
    context: FallbackCloneContext,
): unknown => {
    if (
        value === null ||
        typeof value === "boolean" ||
        typeof value === "bigint" ||
        typeof value === "number" ||
        typeof value === "string" ||
        typeof value === "undefined"
    ) {
        return value;
    }

    if (typeof value === "function" || typeof value === "symbol") {
        throw createDataCloneError("The provided value cannot be cloned.");
    }

    const existingClone: object | undefined = context.seen.get(value);

    if (typeof existingClone !== "undefined") {
        return existingClone;
    }

    if (value instanceof Date) {
        return new Date(value);
    }

    if (value instanceof RegExp) {
        return new RegExp(value.source, value.flags);
    }

    if (value instanceof ArrayBuffer) {
        const clonedArrayBuffer: ArrayBuffer = value.slice(0);

        context.seen.set(value, clonedArrayBuffer);

        return clonedArrayBuffer;
    }

    if (isSharedArrayBuffer(value)) {
        return value;
    }

    if (ArrayBuffer.isView(value)) {
        const clonedBuffer: ArrayBufferLike = cloneFallbackValue(
            value.buffer,
            context,
        ) as ArrayBufferLike;

        if (value instanceof DataView) {
            const clonedDataView: DataView = new DataView(
                clonedBuffer,
                value.byteOffset,
                value.byteLength,
            );

            context.seen.set(value, clonedDataView);

            return clonedDataView;
        }

        if (isTypedArray(value)) {
            const TypedArrayClass: TypedArrayConstructor =
                value.constructor as TypedArrayConstructor;
            const clonedTypedArray: TypedArray = new TypedArrayClass(
                clonedBuffer,
                value.byteOffset,
                value.length,
            );

            context.seen.set(value, clonedTypedArray);

            return clonedTypedArray;
        }
    }

    if (Array.isArray(value)) {
        const clonedArray: unknown[] = Array.from({ length: value.length });

        context.seen.set(value, clonedArray);

        for (let index: number = 0; index < value.length; index += 1) {
            clonedArray[index] = cloneFallbackValue(value[index], context);
        }

        return clonedArray;
    }

    if (value instanceof Map) {
        const clonedMap: Map<unknown, unknown> = new Map<unknown, unknown>();

        context.seen.set(value, clonedMap);

        for (const [entryKey, entryValue] of value.entries()) {
            clonedMap.set(
                cloneFallbackValue(entryKey, context),
                cloneFallbackValue(entryValue, context),
            );
        }

        return clonedMap;
    }

    if (value instanceof Set) {
        const clonedSet: Set<unknown> = new Set<unknown>();

        context.seen.set(value, clonedSet);

        for (const entryValue of value.values()) {
            clonedSet.add(cloneFallbackValue(entryValue, context));
        }

        return clonedSet;
    }

    const prototype: object | null = Object.getPrototypeOf(value) as
        | object
        | null;

    if (prototype !== Object.prototype && prototype !== null) {
        throw createDataCloneError("The provided value cannot be cloned.");
    }

    const clonedObject: Record<PropertyKey, unknown> = Object.create(
        prototype,
    ) as Record<PropertyKey, unknown>;

    context.seen.set(value, clonedObject);

    for (const key of Reflect.ownKeys(value)) {
        const descriptor: PropertyDescriptor | undefined =
            Object.getOwnPropertyDescriptor(value, key);

        if (descriptor?.enumerable !== true || !("value" in descriptor)) {
            continue;
        }

        clonedObject[key] = cloneFallbackValue(descriptor.value, context);
    }

    return clonedObject;
};

const cloneMessageValue = (
    value: unknown,
    transferOrOptions?: StructuredSerializeOptions | Transferable[],
): unknown => {
    const options: StructuredSerializeOptions | undefined =
        normalizeStructuredSerializeOptions(transferOrOptions);

    if (typeof structuredClone === "function") {
        if (typeof options === "undefined") {
            return structuredClone(value);
        }

        return structuredClone(value, options);
    }

    if (
        typeof options?.transfer !== "undefined" &&
        options.transfer.length > 0
    ) {
        throw createDataCloneError(
            "Transfer lists require structuredClone support.",
        );
    }

    return cloneFallbackValue(value, {
        seen: new WeakMap<object, object>(),
    });
};

export { cloneMessageValue };
