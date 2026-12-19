interface ImigiToolHandler {
  (form: HTMLFormElement, files: File[] | null): unknown
}

interface Window {
  [key: string]: any
  imigiToolHandlers: Record<string, ImigiToolHandler>
}
