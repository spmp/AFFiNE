import {
  CanvasElementType,
  DefaultTool,
  OverlayIdentifier,
} from '@blocksuite/affine-block-surface';
import {
  type Connection,
  type ConnectorElementModel,
  ConnectorMode,
  GroupElementModel,
  PointStyle,
  ShapeElementModel,
  ShapeType,
} from '@blocksuite/affine-model';
import { TelemetryProvider } from '@blocksuite/affine-shared/services';
import type { IBound, IVec } from '@blocksuite/global/gfx';
import { Bound } from '@blocksuite/global/gfx';
import type { PointerEventState } from '@blocksuite/std';
import { BaseTool, type GfxModel } from '@blocksuite/std/gfx';

import {
  calculateNearestLocation,
  type ConnectionOverlay,
  ConnectorEndpointLocations,
  ConnectorEndpointLocationsOnActor,
  ConnectorEndpointLocationsOnCallout,
  ConnectorEndpointLocationsOnCloud,
  ConnectorEndpointLocationsOnCube,
  ConnectorEndpointLocationsOnCylinder,
  ConnectorEndpointLocationsOnDataStorage,
  ConnectorEndpointLocationsOnDiamond,
  ConnectorEndpointLocationsOnDocument,
  ConnectorEndpointLocationsOnEllipse,
  ConnectorEndpointLocationsOnHexagon,
  ConnectorEndpointLocationsOnInternalStorage,
  ConnectorEndpointLocationsOnLogicAnd,
  ConnectorEndpointLocationsOnLogicOr,
  ConnectorEndpointLocationsOnNote,
  ConnectorEndpointLocationsOnParallelogram,
  ConnectorEndpointLocationsOnRectangle,
  ConnectorEndpointLocationsOnStep,
  ConnectorEndpointLocationsOnTape,
  ConnectorEndpointLocationsOnTrapezoid,
  ConnectorEndpointLocationsOnTriangle,
  ConnectorEndpointLocationsOnTriangleRight,
  getConnectionLocationsForElement,
} from './connector-manager';

/** Model units: the length of a Line placed by a click (E7 UAT). */
const LINE_CLICK_LENGTH = 100;

enum ConnectorToolMode {
  // Dragging connect
  Dragging,
  // Quick connect
  Quick,
}

export type ConnectorToolOptions = {
  mode: ConnectorMode;
  /** "Line" from the shape browser: no end styles on the new connector. */
  line?: boolean;
};

export class ConnectorTool extends BaseTool<ConnectorToolOptions> {
  static override toolName: string = 'connector';

  // Likes pressing `ESC`
  private _allowCancel = false;

  private _connector: ConnectorElementModel | null = null;

  private _mode: ConnectorToolMode = ConnectorToolMode.Dragging;

  private _source: Connection | null = null;

  private _sourceBounds: IBound | null = null;

  private _sourceLocations: IVec[] = ConnectorEndpointLocations;

  private _startPoint: IVec | null = null;

  /** Lock source position when quick-connecting from a specific anchor. */
  private _lockSourcePosition = false;

  /** Skip next click handler for programmatic quick-connect start. */
  private _skipClickOnce = false;

  private get _overlay() {
    return this.std.get(OverlayIdentifier('connection')) as ConnectionOverlay;
  }

  // Drawn ends attach only when dropped on a node (E4/E7 UAT).
  private readonly _attachOptions = { nodesOnly: true };

  private _createConnector() {
    if (!(this._source && this._startPoint) || !this.gfx.surface) {
      this._source = null;
      this._startPoint = null;
      return;
    }

    const connector = this._addConnector(this._source, {
      position: this._startPoint,
    });
    if (!connector) {
      this._source = null;
      this._startPoint = null;
      return;
    }

    this._connector = connector;
  }

  private _addConnector(
    source: Connection,
    target: Connection
  ): ConnectorElementModel | null {
    if (!this.gfx.surface) return null;

    this.doc.captureSync();
    const id = this.gfx.surface.addElement({
      type: CanvasElementType.CONNECTOR,
      mode: this.activatedOption.mode,
      ...(this.activatedOption.line
        ? {
            frontEndpointStyle: PointStyle.None,
            rearEndpointStyle: PointStyle.None,
          }
        : {}),
      controllers: [],
      source,
      target,
    });

    this.gfx.std.getOptional(TelemetryProvider)?.track('CanvasElementAdded', {
      control: 'canvas:draw',
      page: 'whiteboard editor',
      module: 'toolbar',
      segment: 'toolbar',
      type: CanvasElementType.CONNECTOR,
    });

    return (this.gfx.getElementById(id) as ConnectorElementModel) ?? null;
  }

  override click(e: PointerEventState) {
    if (this._skipClickOnce) {
      this._skipClickOnce = false;
      return;
    }
    if (this._mode === ConnectorToolMode.Dragging) {
      if (this.activatedOption.line) this._placeLine(e);
      return;
    }
    if (!this._connector) return;

    const { id, source, target } = this._connector;
    let focusedId = id;

    if (source?.id && !target?.id) {
      focusedId = source.id;
      this._allowCancel = true;
    }

    this.gfx.tool.setTool(DefaultTool);
    this.gfx.selection.set({ elements: [focusedId] });
  }

  // A click with the Line tool places a short horizontal line; both ends
  // float even on a shape or a node (E7 UAT).
  private _placeLine(e: PointerEventState) {
    const p = this.gfx.viewport.toModelCoord(e.x, e.y);
    const connector = this._addConnector(
      { position: p },
      { position: [p[0] + LINE_CLICK_LENGTH, p[1]] }
    );
    if (!connector) return;

    this.gfx.tool.setTool(DefaultTool);
    this.gfx.selection.set({ elements: [connector.id], editing: false });
  }

  override deactivate() {
    const id = this._connector?.id;

    if (this._allowCancel && id) {
      this.gfx.surface?.deleteElement(id);
    }

    this._overlay?.clear();
    this._mode = ConnectorToolMode.Dragging;
    this._connector = null;
    this._source = null;
    this._sourceBounds = null;
    this._startPoint = null;
    this._allowCancel = false;
    this._lockSourcePosition = false;
    this._skipClickOnce = false;
  }

  override dragEnd() {
    if (this._mode === ConnectorToolMode.Quick) return;
    if (!this._connector) return;

    const connector = this._connector;

    this.doc.captureSync();

    this.gfx.tool.setTool(DefaultTool);
    this.gfx.selection.set({ elements: [connector.id] });
  }

  override dragMove(e: PointerEventState) {
    this.findTargetByPoint([e.x, e.y]);
  }

  override dragStart() {
    if (this._mode === ConnectorToolMode.Quick) return;

    this._createConnector();
  }

  findTargetByPoint(point: IVec) {
    if (!this._connector || !this.gfx.surface) return;

    const { _connector } = this;

    point = this.gfx.viewport.toModelCoord(point[0], point[1]);

    const excludedIds = [];
    if (_connector.source?.id) {
      excludedIds.push(_connector.source.id);
    }

    const target = this._overlay?.renderConnector(
      point,
      excludedIds,
      this._attachOptions
    );
    this.gfx.updateElement(_connector, { target });
  }

  override pointerDown(e: PointerEventState) {
    this._startPoint = this.gfx.viewport.toModelCoord(e.x, e.y);
    this._source =
      this._overlay?.renderConnector(
        this._startPoint,
        [],
        this._attachOptions
      ) ?? null;
  }

  override pointerMove(e: PointerEventState) {
    if (this._mode === ConnectorToolMode.Dragging) return;
    if (!this._sourceBounds) return;
    if (!this._connector) return;
    const sourceId = this._connector.source?.id;
    if (!sourceId) return;

    const point = this.gfx.viewport.toModelCoord(e.x, e.y);
    const target = this._overlay!.renderConnector(
      point,
      [sourceId],
      this._attachOptions
    );

    this._allowCancel = !target.id;
    this._connector.source.position = calculateNearestLocation(
      point,
      this._sourceBounds,
      this._sourceLocations
    );
    if (this._lockSourcePosition && this._source) {
      this._connector.source.position = this._source.position;
    }
    this.gfx.updateElement(this._connector, {
      target,
      source: this._connector.source,
    });
  }

  override pointerUp(_: PointerEventState): void {
    this._overlay?.clear();
  }

  private _getConnectionLocationsForShape(element: GfxModel): IVec[] {
    if (element instanceof ShapeElementModel) {
      switch (element.shapeType) {
        case ShapeType.Rect:
          return ConnectorEndpointLocationsOnRectangle;
        case ShapeType.Triangle:
          return ConnectorEndpointLocationsOnTriangle;
        case ShapeType.Diamond:
          return ConnectorEndpointLocationsOnDiamond;
        case ShapeType.Point:
          return [[0.5, 0.5]];
        case ShapeType.Ellipse:
          return ConnectorEndpointLocationsOnEllipse;
        case ShapeType.TriangleRight:
          return ConnectorEndpointLocationsOnTriangleRight;
        case ShapeType.Hexagon:
          return ConnectorEndpointLocationsOnHexagon;
        case ShapeType.Parallelogram:
          return ConnectorEndpointLocationsOnParallelogram;
        case ShapeType.Trapezoid:
          return ConnectorEndpointLocationsOnTrapezoid;
        case ShapeType.Step:
          return ConnectorEndpointLocationsOnStep;
        case ShapeType.Cylinder:
          return ConnectorEndpointLocationsOnCylinder;
        case ShapeType.Cloud:
          return ConnectorEndpointLocationsOnCloud;
        case ShapeType.Document:
          return ConnectorEndpointLocationsOnDocument;
        case ShapeType.Note:
          return ConnectorEndpointLocationsOnNote;
        case ShapeType.Cube:
          return ConnectorEndpointLocationsOnCube;
        case ShapeType.Callout:
          return ConnectorEndpointLocationsOnCallout;
        case ShapeType.Actor:
          return ConnectorEndpointLocationsOnActor;
        case ShapeType.DataStorage:
          return ConnectorEndpointLocationsOnDataStorage;
        case ShapeType.Tape:
          return ConnectorEndpointLocationsOnTape;
        case ShapeType.InternalStorage:
          return ConnectorEndpointLocationsOnInternalStorage;
        case ShapeType.LogicAnd:
          return ConnectorEndpointLocationsOnLogicAnd;
        case ShapeType.LogicOr:
          return ConnectorEndpointLocationsOnLogicOr;
        case ShapeType.DrawioStencil:
          return getConnectionLocationsForElement(element).locations;
        default:
          return ConnectorEndpointLocations;
      }
    }
    return ConnectorEndpointLocations;
  }

  quickConnect(point: IVec, element: GfxModel) {
    this._lockSourcePosition = false;
    this._startPoint = this.gfx.viewport.toModelCoord(point[0], point[1]);
    this._mode = ConnectorToolMode.Quick;
    this._sourceBounds = Bound.deserialize(element.xywh);
    this._sourceBounds.rotate = element.rotate;
    this._sourceLocations = this._getConnectionLocationsForShape(element);

    this._source = {
      id: element.id,
      position: calculateNearestLocation(
        this._startPoint,
        this._sourceBounds,
        this._sourceLocations
      ),
    };
    this._allowCancel = true;

    this._createConnector();

    if (element instanceof GroupElementModel && this._overlay) {
      this._overlay.sourceBounds = this._sourceBounds;
    }

    this.findTargetByPoint(point);
  }

  quickConnectFromAnchor(point: IVec, element: GfxModel, position: IVec) {
    this._skipClickOnce = true;
    this._lockSourcePosition = true;
    this._startPoint = this.gfx.viewport.toModelCoord(point[0], point[1]);
    this._mode = ConnectorToolMode.Quick;
    this._sourceBounds = Bound.deserialize(element.xywh);
    this._sourceBounds.rotate = element.rotate;
    this._sourceLocations =
      element instanceof ShapeElementModel &&
      element.shapeType === ShapeType.Triangle
        ? ConnectorEndpointLocationsOnTriangle
        : ConnectorEndpointLocations;

    this._source = {
      id: element.id,
      position,
    };
    this._allowCancel = true;

    this._createConnector();

    if (element instanceof GroupElementModel && this._overlay) {
      this._overlay.sourceBounds = this._sourceBounds;
    }

    this.findTargetByPoint(point);
  }

  /**
   * Finishes a connector started from a node by a drag (hover widget): it
   * ends where it is and the tool returns to default. Without this it kept
   * following the pointer after release and detached from its target.
   */
  finishQuickConnect() {
    const connector = this._connector;
    if (this._mode !== ConnectorToolMode.Quick || !connector) return;
    this._allowCancel = false;
    this.gfx.tool.setTool(DefaultTool);
    this.gfx.selection.set({ elements: [connector.id] });
  }

  getNextMode() {
    // reorder the enum values
    const modes = [
      ConnectorMode.Curve,
      ConnectorMode.Orthogonal,
      ConnectorMode.Straight,
    ];

    const currentIndex = modes.indexOf(this.activatedOption.mode);
    const nextIndex = (currentIndex + 1) % modes.length;
    return modes[nextIndex];
  }
}
