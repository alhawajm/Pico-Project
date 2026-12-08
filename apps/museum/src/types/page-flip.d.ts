// page-flip 2.0.7 ships its runtime without declarations. Describe the public API used here.
declare module "page-flip" {
  type Point = { x: number; y: number };
  export class PageFlip {
    constructor(element: HTMLElement, settings: Record<string, string | number | boolean>);
    loadFromHTML(elements: HTMLElement[]): void;
    destroy(): void;
    update(): void;
    flip(page: number, corner?: "top" | "bottom"): void;
    turnToPage(page: number): void;
    startUserTouch(point: Point): void;
    userMove(point: Point, touch: boolean): void;
    userStop(point: Point, swipe?: boolean): void;
    getState(): string;
    getFlipController(): { fold(point: Point): void };
    getBoundsRect(): { left: number; top: number; width: number; height: number; pageWidth: number };
    getUI(): { getDistElement(): HTMLElement };
    getSettings(): { flippingTime: number };
    on(event: "flip", callback: (event: { data: number }) => void): this;
    on(event: "changeState", callback: (event: { data: string }) => void): this;
  }
}
