// Rotation is presentation/default placement only: saved poses are never changed.
const usbUp={
 'board-esp32-devkit-v1':180,'board-esp32-devkitc-v4':180,
 'board-esp32-c3-devkitc-02':180,'board-esp32-s3-devkitc-1':180,
 'board-esp32-s3-supermini':90,'board-seeed-xiao-esp32c6':90,
};
export const boardPlacementAngle=kind=>usbUp[kind]||0;
export function boardPreviewGeometry(kind,width,height){const angle=boardPlacementAngle(kind),quarter=angle%180!==0;return {width:quarter?height:width,height:quarter?width:height,transform:`translate(${(quarter?height:width)/2} ${(quarter?width:height)/2}) rotate(${angle}) translate(${-width/2} ${-height/2})`};}
