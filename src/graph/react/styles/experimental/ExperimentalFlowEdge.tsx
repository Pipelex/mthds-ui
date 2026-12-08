import { BaseEdge, getBezierPath, Position } from "@xyflow/react";
import type { Edge, EdgeProps } from "@xyflow/react";
import { fitRoute, routeLabelCenter } from "@graph/edgeRoutes";
import type { RoutedEdgeData } from "@graph/react/rfTypes";
import { flowingRoutePath } from "@graph/styles/experimental/flowPath";

/**
 * Spike (experimental branch only): the experimental style's arrow. It follows
 * the route the layout computed, as the routed edge does, but draws each
 * sideways jog as an S-curve (`flowingRoutePath`), so branches fan out and
 * merge rather than turning square corners. On the subject's thread and a
 * decision's branches (`flowPulse`), a pulse travels along it in the
 * direction of the flow, in the arrow's own colour; the stylesheet stops it
 * under `prefers-reduced-motion` and in the still presentation. Once a node
 * is dragged off its route, the arrow falls back to a free curve.
 */
export function ExperimentalFlowEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  label,
  labelStyle,
  labelShowBg,
  labelBgStyle,
  labelBgPadding,
  labelBgBorderRadius,
  style,
  markerEnd,
  markerStart,
  interactionWidth,
}: EdgeProps<Edge<RoutedEdgeData>>) {
  const axis = sourcePosition === Position.Left || sourcePosition === Position.Right ? "x" : "y";
  const route = data?.route;
  const fitted = route
    ? fitRoute(route.points, { x: sourceX, y: sourceY }, { x: targetX, y: targetY })
    : null;
  const flowing = fitted ? flowingRoutePath(fitted, axis) : null;

  let path: string;
  let labelX: number;
  let labelY: number;
  if (route && fitted && flowing) {
    path = flowing;
    ({ x: labelX, y: labelY } = routeLabelCenter(route, fitted));
  } else {
    [path, labelX, labelY] = getBezierPath({
      sourceX,
      sourceY,
      targetX,
      targetY,
      sourcePosition,
      targetPosition,
    });
  }

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        labelX={labelX}
        labelY={labelY}
        label={label}
        labelStyle={labelStyle}
        labelShowBg={labelShowBg}
        labelBgStyle={labelBgStyle}
        labelBgPadding={labelBgPadding}
        labelBgBorderRadius={labelBgBorderRadius}
        style={style}
        markerEnd={markerEnd}
        markerStart={markerStart}
        interactionWidth={interactionWidth}
      />
      {data?.flowPulse && (
        <path
          className="experimental-flow-pulse"
          d={path}
          pathLength={100}
          style={{ stroke: style?.stroke }}
          aria-hidden="true"
        />
      )}
    </>
  );
}
