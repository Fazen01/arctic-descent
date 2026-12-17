import * as T from 'three';

// Animation can cost more than drawing the character. Reject whole
// rigs before posing them, using the final camera for this frame.
// Include off-screen casters in the same volume used by the sun.
export function riderVisibility(){
 const eye=new T.Frustum(),sun=new T.Frustum(),matrix=new T.Matrix4(),bounds=new T.Sphere();
 let shadows=false;
 function visible(east,height,north,radius){
   bounds.center.set(east,height,-north);
   bounds.radius=radius;
   return eye.intersectsSphere(bounds)||(shadows&&sun.intersectsSphere(bounds));
 }
 return function prepare(camera,light,cast,mirror){
   // The avalanche inset has its own moving camera. Keep both views.
   if(mirror)return null;
   camera.updateMatrixWorld();
   eye.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
   shadows=cast;
   if(cast){
     const shadow=light.shadow.camera;
     matrix.identity().lookAt(light.position,light.target.position,shadow.up)
       .setPosition(light.position).invert().premultiply(shadow.projectionMatrix);
     sun.setFromProjectionMatrix(matrix);
   }
   return visible;
 };
}
