import React from 'react';
import { PIN_POS, TEE_POS } from '../game/CourseData';

interface Props {
  ballX: number;
  ballZ: number;
  aimYaw: number;
  clubMaxYards: number;
}

export const Minimap: React.FC<Props> = ({ ballX, ballZ, aimYaw, clubMaxYards }) => {
  // Map world (x: -65..75, z: 20..-445) into SVG (110 x 210)
  const W = 110;
  const H = 210;
  const toSvgX = (x: number) => ((x + 65) / 140) * W;
  const toSvgY = (z: number) => ((20 - z) / 465) * H;

  const bx = toSvgX(ballX);
  const by = toSvgY(ballZ);
  const px = toSvgX(PIN_POS.x);
  const py = toSvgY(PIN_POS.z);

  const dirX = -Math.sin(aimYaw);
  const dirZ = -Math.cos(aimYaw);
  const aimEndX = toSvgX(ballX + dirX * clubMaxYards);
  const aimEndY = toSvgY(ballZ + dirZ * clubMaxYards);

  return (
    <div className="minimap-card" title="Course Minimap">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        {/* Ocean background */}
        <rect x={0} y={0} width={W} height={H} rx={10} fill="#166088" />

        {/* Island rough */}
        <path
          d={`M ${toSvgX(-45)} ${toSvgY(15)}
              Q ${toSvgX(-55)} ${toSvgY(-160)} ${toSvgX(-30)} ${toSvgY(-435)}
              Q ${toSvgX(20)} ${toSvgY(-455)} ${toSvgX(55)} ${toSvgY(-425)}
              Q ${toSvgX(60)} ${toSvgY(-200)} ${toSvgX(42)} ${toSvgY(15)} Z`}
          fill="#2d6a3e"
        />

        {/* Fairway */}
        <path
          d={`M ${toSvgX(TEE_POS.x - 12)} ${toSvgY(TEE_POS.z)}
              L ${toSvgX(6 - 18)} ${toSvgY(-150)}
              L ${toSvgX(15 - 18)} ${toSvgY(-280)}
              L ${toSvgX(PIN_POS.x - 16)} ${toSvgY(PIN_POS.z)}
              L ${toSvgX(PIN_POS.x + 16)} ${toSvgY(PIN_POS.z)}
              L ${toSvgX(15 + 18)} ${toSvgY(-280)}
              L ${toSvgX(6 + 18)} ${toSvgY(-150)}
              L ${toSvgX(TEE_POS.x + 12)} ${toSvgY(TEE_POS.z)} Z`}
          fill="#4cb944"
        />

        {/* Bunkers */}
        <circle cx={toSvgX(-4)} cy={toSvgY(-392)} r={5} fill="#ebd294" />
        <circle cx={toSvgX(35)} cy={toSvgY(-235)} r={4.5} fill="#ebd294" />

        {/* Green */}
        <circle cx={px} cy={py} r={8.5} fill="#6ee777" stroke="#fff" strokeWidth={0.8} />

        {/* Aim line */}
        <line
          x1={bx}
          y1={by}
          x2={aimEndX}
          y2={aimEndY}
          stroke="#fff176"
          strokeWidth={1.3}
          strokeDasharray="3 2"
        />
        <circle cx={aimEndX} cy={aimEndY} r={2.5} fill="none" stroke="#fff176" strokeWidth={1.2} />

        {/* Pin */}
        <circle cx={px} cy={py} r={2.5} fill="#ff4757" stroke="#fff" strokeWidth={0.8} />

        {/* Ball */}
        <circle cx={bx} cy={by} r={3.2} fill="#ffffff" stroke="#0e2a4a" strokeWidth={1.2} />
      </svg>
    </div>
  );
};
