import {
  EdgelessCRUDIdentifier,
  OverlayIdentifier,
} from '@blocksuite/affine-block-surface';
import {
  type ConnectionOverlay,
  ConnectorTool,
  getShapeNodes,
  pointRingHit,
} from '@blocksuite/affine-gfx-connector';
import {
  DEFAULT_CONNECTOR_MODE,
  ShapeElementModel,
} from '@blocksuite/affine-model';
import { EditPropsStore } from '@blocksuite/affine-shared/services';
import { stopPropagation } from '@blocksuite/affine-shared/utils';
import type { IVec } from '@blocksuite/global/gfx';
import { Vec } from '@blocksuite/global/gfx';
import { WidgetComponent, WidgetViewExtension } from '@blocksuite/std';
import { GfxControllerIdentifier, type GfxModel } from '@blocksuite/std/gfx';
import { css, html, nothing } from 'lit';
import { state } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import { literal, unsafeStatic } from 'lit/static-html.js';

type ShapeNode = ReturnType<typeof getShapeNodes>[number];

export const AFFINE_EDGELESS_CONNECTOR_ANCHORS_WIDGET =
  'affine-edgeless-connector-anchors-widget';

export class EdgelessConnectorAnchorsWidget extends WidgetComponent {
  static override styles = css`
    :host {
      position: absolute;
      inset: 0;
      pointer-events: none;
      /* above the selection box (z-index 1), whose resize handles would
         otherwise cover the node label handles; only those take events */
      z-index: 2;
    }

    /* Node labels (E11): a handle beside each node opens its text box.
       Drawn like the connector nodes: faint until hovered. */
    .node-label-handle {
      position: absolute;
      width: 10px;
      height: 10px;
      margin: -5px 0 0 -5px;
      box-sizing: border-box;
      border-radius: 50%;
      border: 1px solid var(--affine-primary-color);
      background: white;
      opacity: 0.3;
      cursor: text;
      pointer-events: auto;
      touch-action: none;
    }

    .node-label-handle:hover {
      opacity: 1;
      background: var(--affine-primary-color);
    }

    .node-label-editor {
      position: absolute;
      min-width: 60px;
      padding: 2px 4px;
      font: inherit;
      font-size: 13px;
      line-height: 1.3;
      border: 1px solid var(--affine-primary-color);
      border-radius: 4px;
      background: var(--affine-background-overlay-panel-color);
      color: var(--affine-text-primary-color);
      resize: none;
      outline: none;
      pointer-events: auto;
      field-sizing: content;
    }
  `;

  /** The node label being edited (E11). */
  @state()
  private accessor _labelEdit: {
    shapeId: string;
    key: string;
    value: string;
  } | null = null;

  private _labelEditorFocused = false;

  @state()
  private accessor _dragging = false;

  private _hoveredElement: GfxModel | null = null;

  private _hoverHighlight: IVec | null = null;

  private _hoverConnection: { id?: string; position?: IVec } | null = null;

  private _pendingPointer: IVec | null = null;
  private _hoverRafId: number | null = null;

  private _touchAnchorsVisible = false;

  private _touchLongPressTimer: number | null = null;

  private _touchLongPressStart: IVec | null = null;

  /** Where a connector started from a node began (view coordinates). */
  private _quickStart: IVec | null = null;

  /**
   * A connector dragged out of a node is finished on release; a plain click
   * (no move) keeps the click-then-click mode.
   */
  private _endQuickStart(state: { x: number; y: number }) {
    const start = this._quickStart;
    if (!start) return;
    this._quickStart = null;
    if (Vec.dist([state.x, state.y], start) > 4) {
      this._gfx.tool.get(ConnectorTool).finishQuickConnect();
    }
  }

  private _updateHoverState(viewPoint: IVec, isTouch: boolean) {
    const gfx = this._gfx;
    const [x, y] = gfx.viewport.toModelCoord(viewPoint[0], viewPoint[1]);
    const result = this._overlay?.renderConnector([x, y]);
    if (!result?.id) {
      this._clearOverlay();
      return false;
    }

    const element = gfx.getElementById(result.id) as GfxModel | null;
    if (!element) {
      this._clearOverlay();
      return false;
    }
    // A Point (E3): the dot itself selects and moves; the ring just outside
    // it starts a connector from its centre node.
    const zoom = gfx.viewport.zoom;
    if (pointRingHit(element, element.elementBound.center, zoom) === 'dot') {
      const onRing = pointRingHit(element, [x, y], zoom) === 'ring';
      const center = element.elementBound.center;
      this._hoveredElement = element;
      this._hoverHighlight = onRing ? center : null;
      this._hoverConnection = onRing ? result : null;
      this._overlay!.highlightPoint = null;
      this._overlay!.pointRing = { element, active: onRing };
      (
        this._overlay as ConnectionOverlay & {
          _renderer?: { refresh?: () => void };
        }
      )._renderer?.refresh?.();
      return true;
    }
    this._overlay!.pointRing = null;

    const radius = isTouch ? 14 : 8;
    const points = this._overlay?.points ?? [];
    let nearestPoint: IVec | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;

    for (const point of points) {
      const viewAnchor = gfx.viewport.toViewCoord(point[0], point[1]);
      const distance = Vec.dist(viewAnchor, viewPoint);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestPoint = point;
      }
    }

    this._hoveredElement = element;
    if (nearestPoint && nearestDistance <= radius) {
      this._hoverHighlight = nearestPoint;
      this._hoverConnection = result;
      this._overlay!.highlightPoint = nearestPoint;
    } else {
      this._hoverHighlight = null;
      this._hoverConnection = null;
      this._overlay!.highlightPoint = null;
    }

    (
      this._overlay as ConnectionOverlay & {
        _renderer?: { refresh?: () => void };
      }
    )._renderer?.refresh?.();

    return true;
  }

  private _cancelTouchLongPress() {
    if (this._touchLongPressTimer !== null) {
      clearTimeout(this._touchLongPressTimer);
      this._touchLongPressTimer = null;
    }
    this._touchLongPressStart = null;
  }

  private _updateHoverFromViewPoint(viewPoint: IVec) {
    return this._updateHoverState(viewPoint, true);
  }

  private _clearOverlay() {
    this._touchAnchorsVisible = false;
    this._hoveredElement = null;
    this._hoverHighlight = null;
    this._hoverConnection = null;
    this._overlay?.clear();
  }

  private _isHoverToInitiateEnabled() {
    return (
      this.std.get(EditPropsStore).lastProps$.value.connector.hoverToInitiate ??
      true
    );
  }

  private get _overlay() {
    return this.std.get(OverlayIdentifier('connection')) as ConnectionOverlay;
  }

  private get _gfx() {
    return this.std.get(GfxControllerIdentifier);
  }

  override firstUpdated() {
    this.style.pointerEvents = 'none';
    this.tabIndex = -1;
    this.setAttribute('aria-hidden', 'true');

    const { _disposables } = this;
    const gfx = this._gfx;
    const std = this.std;

    // Label handles follow the selection, the viewport and the shape.
    const refresh = () => this.requestUpdate();
    _disposables.add(gfx.selection.slots.updated.subscribe(refresh));
    _disposables.add(gfx.viewport.viewportUpdated.subscribe(refresh));
    _disposables.add(gfx.tool.currentToolName$.subscribe(refresh));
    _disposables.add(
      gfx.surface$.subscribe(surface => {
        if (!surface) return;
        _disposables.add(surface.elementUpdated.subscribe(refresh));
      })
    );
    const edgeless = std.view.getBlock(std.store.root!.id);
    if (!edgeless?.host?.event) {
      return;
    }

    _disposables.add(
      edgeless.host.event.add('dragStart', () => {
        this._dragging = true;
      })
    );

    _disposables.add(
      edgeless.host.event.add('dragEnd', ctx => {
        this._dragging = false;
        this._clearOverlay();
        this._endQuickStart(ctx.get('pointerState'));
      })
    );

    _disposables.add(
      edgeless.host.event.add('pointerMove', ctx => {
        if (!this._isHoverToInitiateEnabled()) {
          this._cancelTouchLongPress();
          this._clearOverlay();
          return;
        }

        const state = ctx.get('pointerState');
        const isTouch = state.raw.pointerType === 'touch';

        if (isTouch) {
          const start = this._touchLongPressStart;
          if (start) {
            const dist = Vec.dist([state.x, state.y], start);
            if (dist > 8) {
              this._cancelTouchLongPress();
            }
          }

          if (!this._touchAnchorsVisible) {
            return;
          }
        }

        const tool = gfx.tool.currentTool$.peek();
        if (tool && !['default', 'connector'].includes(tool.toolName)) {
          this._clearOverlay();
          return;
        }

        this._pendingPointer = [state.x, state.y];
        if (this._hoverRafId) return;
        this._hoverRafId = requestAnimationFrame(() => {
          this._hoverRafId = null;
          const pending = this._pendingPointer;
          if (!pending) return;
          this._pendingPointer = null;

          this._updateHoverState(pending, isTouch);
        });
      })
    );

    _disposables.add(
      edgeless.host.event.add('pointerDown', ctx => {
        if (this._dragging) {
          return;
        }
        if (!this._isHoverToInitiateEnabled()) {
          this._cancelTouchLongPress();
          this._clearOverlay();
          return;
        }
        const state = ctx.get('pointerState');
        const isTouch = state.raw.pointerType === 'touch';

        if (isTouch) {
          if (!this._touchAnchorsVisible) {
            this._cancelTouchLongPress();
            this._touchLongPressStart = [state.x, state.y];
            this._touchLongPressTimer = window.setTimeout(() => {
              this._touchLongPressTimer = null;
              const start = this._touchLongPressStart;
              if (!start || this._dragging) return;
              this._touchAnchorsVisible = this._updateHoverFromViewPoint(start);
            }, 420);
            return;
          }

          if (!this._updateHoverFromViewPoint([state.x, state.y])) {
            this._clearOverlay();
            return;
          }
        }

        if (gfx.tool.currentToolName$.peek() === 'connector') {
          const connectorTool = gfx.tool.get(ConnectorTool) as unknown as {
            _connector?: unknown;
          };
          if (connectorTool?._connector) {
            return;
          }
        }
        if (!this._hoveredElement || !this._hoverHighlight) return;

        const highlightView = gfx.viewport.toViewCoord(
          this._hoverHighlight[0],
          this._hoverHighlight[1]
        );
        const dist = Vec.dist([state.x, state.y], highlightView);
        const onPointRing =
          pointRingHit(
            this._hoveredElement,
            gfx.viewport.toModelCoord(state.x, state.y),
            gfx.viewport.zoom
          ) === 'ring';
        const isPoint =
          pointRingHit(
            this._hoveredElement,
            this._hoveredElement.elementBound.center,
            gfx.viewport.zoom
          ) === 'dot';
        if (isPoint ? !onPointRing : dist > (isTouch ? 14 : 8)) {
          if (isTouch) {
            this._clearOverlay();
          }
          return;
        }

        stopPropagation(state.raw);

        const lastMode =
          std.get(EditPropsStore).lastProps$.value.connector.mode ??
          DEFAULT_CONNECTOR_MODE;
        // A drag from a node with the Line tool stays a Line (E7).
        const current = gfx.tool.currentTool$.peek();
        gfx.tool.setTool(
          ConnectorTool,
          current instanceof ConnectorTool && current.activatedOption.line
            ? current.activatedOption
            : { mode: lastMode }
        );
        const tool = gfx.tool.get(ConnectorTool);
        const anchor = this._hoverConnection;
        if (anchor?.position) {
          tool.quickConnectFromAnchor(
            [state.x, state.y],
            this._hoveredElement,
            anchor.position as IVec
          );
        } else {
          if (isTouch) {
            this._clearOverlay();
            return;
          }
          tool.quickConnect([state.x, state.y], this._hoveredElement);
        }
        this._quickStart = [state.x, state.y];
        this._dragging = true;
      })
    );

    _disposables.add(
      edgeless.host.event.add('pointerUp', ctx => {
        this._cancelTouchLongPress();
        this._dragging = false;
        this._endQuickStart(ctx.get('pointerState'));
      })
    );
  }

  override disconnectedCallback() {
    this._cancelTouchLongPress();
    super.disconnectedCallback();
  }

  /** The single selected shape showing node label handles, if any. */
  private _labelTarget() {
    const gfx = this._gfx;
    if (this._dragging) return null;
    if (gfx.tool.currentToolName$.peek() !== 'default') return null;
    const { selectedElements, editing } = gfx.selection;
    if (editing || selectedElements.length !== 1) return null;
    const shape = selectedElements[0];
    if (!(shape instanceof ShapeElementModel) || !shape.nodeLabelsEnabled) {
      return null;
    }
    const nodes = getShapeNodes(shape);
    return nodes.length > 0 ? { shape, nodes } : null;
  }

  private _openLabelEditor(shape: ShapeElementModel, key: string) {
    this._commitLabel();
    this._labelEditorFocused = false;
    this._labelEdit = {
      shapeId: shape.id,
      key,
      value: shape.nodeLabels?.[key] ?? '',
    };
  }

  /** Saves the label being edited; an empty one is removed. */
  private _commitLabel() {
    const edit = this._labelEdit;
    if (!edit) return;
    this._labelEdit = null;
    const crud = this.std.get(EdgelessCRUDIdentifier);
    const shape = crud.getElementById(edit.shapeId);
    if (!(shape instanceof ShapeElementModel)) return;
    const nodeLabels = { ...shape.nodeLabels };
    if (edit.value.trim()) {
      nodeLabels[edit.key] = edit.value;
    } else {
      delete nodeLabels[edit.key];
    }
    crud.updateElement(shape.id, { nodeLabels });
  }

  private readonly _onLabelKeydown = (e: KeyboardEvent) => {
    // The canvas's shortcuts (tools, Delete) must not see the typing.
    e.stopPropagation();
    if (e.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      this._commitLabel();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      this._labelEdit = null;
    }
  };

  override updated() {
    if (this._labelEdit && !this._labelEditorFocused) {
      const editor =
        this.renderRoot.querySelector<HTMLTextAreaElement>(
          '.node-label-editor'
        );
      if (editor) {
        this._labelEditorFocused = true;
        editor.focus();
        editor.select();
      }
    }
  }

  /** The text box opens where the label is drawn, growing away from it. */
  private _labelEditorStyle(node: ShapeNode, side: number) {
    const viewport = this._gfx.viewport;
    const dir: IVec = [node.normal[0] * side, node.normal[1] * side];
    const gap = 6 / viewport.zoom;
    const [x, y] = viewport.toViewCoord(
      node.point[0] + dir[0] * gap,
      node.point[1] + dir[1] * gap
    );
    const tx = dir[0] > 0.38 ? '0' : dir[0] < -0.38 ? '-100%' : '-50%';
    const ty = dir[1] > 0.38 ? '0' : dir[1] < -0.38 ? '-100%' : '-50%';
    return {
      left: `${x}px`,
      top: `${y}px`,
      transform: `translate(${tx}, ${ty})`,
    };
  }

  override render() {
    const target = this._labelTarget();
    if (!target) {
      if (this._labelEdit) queueMicrotask(() => this._commitLabel());
      return nothing;
    }
    const { shape, nodes } = target;
    const viewport = this._gfx.viewport;
    // A handle sits across the node from its label, so it never covers the
    // text (outside the shape for the default inside labels), and clear of
    // the node's own hover radius.
    const side = shape.nodeLabelPlacement === 'outside' ? -1 : 1;
    const offset = 14 / viewport.zoom;
    const edit = this._labelEdit?.shapeId === shape.id ? this._labelEdit : null;
    const stop = (e: Event) => e.stopPropagation();

    return html`${nodes.map(node => {
      const [x, y] = viewport.toViewCoord(
        node.point[0] + node.normal[0] * side * offset,
        node.point[1] + node.normal[1] * side * offset
      );
      return html`<div
          class="node-label-handle"
          data-key=${node.key}
          title="Node label"
          style=${styleMap({ left: `${x}px`, top: `${y}px` })}
          @pointerdown=${(e: PointerEvent) => {
            e.stopPropagation();
            e.preventDefault();
            this._openLabelEditor(shape, node.key);
          }}
          @click=${stop}
        ></div>
        ${
          edit?.key === node.key
            ? html`<textarea
                class="node-label-editor"
                rows="1"
                style=${styleMap(this._labelEditorStyle(node, -side))}
                .value=${edit.value}
                @input=${(e: InputEvent) => {
                  edit.value = (e.target as HTMLTextAreaElement).value;
                }}
                @keydown=${this._onLabelKeydown}
                @keyup=${stop}
                @pointerdown=${stop}
                @blur=${() => this._commitLabel()}
              ></textarea>`
            : nothing
        }`;
    })}`;
  }
}

export const connectorAnchorsWidget = WidgetViewExtension(
  'affine:page',
  AFFINE_EDGELESS_CONNECTOR_ANCHORS_WIDGET,
  literal`${unsafeStatic(AFFINE_EDGELESS_CONNECTOR_ANCHORS_WIDGET)}`
);

declare global {
  interface HTMLElementTagNameMap {
    'affine-edgeless-connector-anchors-widget': EdgelessConnectorAnchorsWidget;
  }
}
