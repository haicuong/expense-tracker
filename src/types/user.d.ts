export type ActionState<TFields extends string = string, TData = undefined> =
  | {
      success: true;
      message?: string;
      data?: TData;
    }
  | {
      success: false;
      message?: string;
      fieldErrors?: Partial<Record<TFields, string[]>>;
    };
