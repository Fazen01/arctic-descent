// Shared by the close snow tiles and the regional mountains. Steepness is
// 1 - normal.y, with extra exposure at convex breaks in the measured slope.
// The small fractures and snow pockets are an interpretation, not survey data.
export const cragsGLSL=`
vec2 bedrock(vec3 p,float exposure) {
  // Two dipping, slightly buckled bedding planes. The height term keeps
  // strata nearly horizontal even where a wall is very steep.
  vec2 q=p.xz;
  float fold=texture2D(iceNoise,q*.000038).r-.5;
  float joint=texture2D(iceNoise,(q+p.y*.19)*.00021).r-.5;
  float h=p.y+dot(q,vec2(.052,-.084))+fold*19.+joint*3.;
  vec2 layer=vec2(dot(q,vec2(.68,.73)),h);
  float seam=texture2D(iceNoise,layer*vec2(.000087,.00049)).r-.5;
  float split=texture2D(iceNoise,vec2(q.x-q.y,h)*vec2(.00055,.0017)).r-.5;
  float face=texture2D(iceNoise,(q+p.y*vec2(-.37,.61))*.0013).r-.5;
  float flake=texture2D(iceNoise,layer*vec2(.003,.007)).r-.5;
  float lip=abs(seam+.34*split);
  // Split broad slopes into ledges separated by pockets of windblown snow.
  float rank=min(exposure,.45)+.088*fold+.14*joint+.29*seam+.22*split+.23*face+.19*flake;
  // A narrow transition at the margin of each snow cap, filtered for distance.
  float aa=clamp(.42*fwidth(rank),.011,.092);
  float openFace=smoothstep(.465-aa,.465+aa,rank);
  float facets=.46+.48*step(.02,face)+.43*split+.53*flake+.33*lip;
  return vec2(openFace,facets);
}
`;
