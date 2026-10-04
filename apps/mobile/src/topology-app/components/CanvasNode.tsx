import React from "react";
import Draggable from "./Draggable";
import NodeCard from "./NodeCard";

interface Props {
  x: number;
  y: number;
  icon: string;
  photo?: string;
  title: string;
  subtitle?: string;
  color: string;
  selected?: boolean;
  onMove: (x: number, y: number) => void;
  /** tap sencillo (modo conectar) */
  onTap: () => void;
  /** doble tap → editar */
  onDoubleTap: () => void;
  onDragMove?: (x: number, y: number) => void;
  onDrop?: (x: number, y: number) => void;
  onDragCancel?: () => void;
  /** comienza un arrastre real (p. ej. cerrar el menú de acciones) */
  onDragStart?: () => void;
  width?: number;
}

/** Nodo suelto (top-level) y arrastrable en el lienzo. Se usa solo para
 *  dispositivos que NO están dentro de un edificio ni de un contenedor.
 *  Todo el gesto (tap, doble tap, arrastre) lo maneja el <Draggable>;
 *  la tarjeta interior es visual (interactive=false) para que el responder
 *  no se lo pelee y arrastrar no abra menús sin querer. */
export default function CanvasNode({ photo, x, y, icon, title, subtitle, color, selected, onMove, onTap, onDoubleTap, onDragMove, onDrop, onDragCancel, onDragStart, width }: Props) {
  return (
    <Draggable x={x} y={y} onMove={onMove} onTap={onTap} onDoubleTap={onDoubleTap} onDragMove={onDragMove} onDrop={onDrop} onDragCancel={onDragCancel} onDragStart={onDragStart} zIndex={2}>
      <NodeCard
        photo={photo}
        icon={icon}
        title={title}
        subtitle={subtitle}
        color={color}
        selected={selected}
        width={width}
        interactive={false}
      />
    </Draggable>
  );
}
