import React, { useState } from 'react';

interface NanoVnaSchematicProps {
  connected: boolean;
}

/**
 * Renders the user's exact NanoVNA-H USB connection artwork (transparent PNG)
 * cleanly without any overlapping boxes. Shows full color when connected and
 * a muted disconnected treatment when USB is unplugged.
 */
export const NanoVnaSchematic: React.FC<NanoVnaSchematicProps> = ({ connected }) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="flex h-full w-full items-center justify-center px-2 py-1">
      {!imgFailed ? (
        <img
          src="/assets/aistudio/nanovna_usb_transparent.png"
          alt="NanoVNA-H connected to laptop via USB"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`max-h-[220px] w-auto max-w-full object-contain select-none transition-all duration-200 ${
            connected ? 'opacity-100' : 'opacity-65 grayscale-[60%]'
          }`}
        />
      ) : (
        <div className="flex w-full items-center justify-center rounded-md border-2 border-dashed border-black bg-[#F8FAFC] p-6 text-xs font-bold text-slate-600">
          NanoVNA-H USB {connected ? 'Connected' : 'Disconnected'}
        </div>
      )}
    </div>
  );
};
