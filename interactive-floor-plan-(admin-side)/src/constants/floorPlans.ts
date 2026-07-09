import floorPlanGround from '../assets/images/floor_plan.png';
import floorPlanLvl2 from '../assets/images/floor_plan_lvl2.png';

export interface FloorConfig {
  id: string;
  name: string;
  image: string;
  width: number;
  height: number;
  isCustom: boolean;
}

/** Default floor configs — seed template for new company registration only. */
export const DEFAULT_FLOORS: FloorConfig[] = [
  { id: 'ground', name: 'Ground Floor', image: floorPlanGround, width: 1000, height: 1250, isCustom: false },
  { id: '2nd', name: '2nd Floor', image: floorPlanLvl2, width: 1000, height: 967, isCustom: false },
];

export const DEFAULT_FLOOR_IMAGE = floorPlanGround;
