'use client';

import { CameraOff, Keyboard, ScanQrCode } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { IScannerControls } from '@zxing/browser';

import { Button } from '@doctoli/console-ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@doctoli/console-ui/card';
import { Input } from '@doctoli/console-ui/input';
import { Label } from '@doctoli/console-ui/label';
import type { InsuredMember } from '@doctoli/domain/coverage';
import { encodeMemberQr } from '@doctoli/domain/member-qr';

type CameraState = 'starting' | 'scanning' | 'unavailable';

/**
 * Reads the patient's member QR, from the webcam or typed in.
 *
 * The camera runs while this component is mounted and stops the moment a code
 * is read or the component unmounts; it is never left streaming behind a
 * rights panel. Webcams at a front desk fail often enough (no camera, a
 * refused permission, a page served over plain http) that the typed code is a
 * first-class path, not an afterthought: it accepts the full QR string.
 *
 * `@zxing/browser` is imported dynamically inside the effect, so neither the
 * server render nor the build ever evaluates code that touches `navigator`.
 */
export function MemberScanner({
  onCode,
  demoMembers,
}: {
  onCode: (raw: string) => void;
  /** Members for which a fresh demo code can be filled in. */
  demoMembers?: InsuredMember[];
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [camera, setCamera] = useState<CameraState>('starting');
  const [typed, setTyped] = useState('');

  // The latest callback, read from the decode loop without restarting the camera.
  const onCodeRef = useRef(onCode);
  useEffect(() => {
    onCodeRef.current = onCode;
  }, [onCode]);

  useEffect(() => {
    let cancelled = false;
    let controls: IScannerControls | undefined;
    let decoded = false;

    const stop = () => {
      controls?.stop();
      controls = undefined;
    };

    (async () => {
      try {
        const { BrowserQRCodeReader } = await import('@zxing/browser');
        if (cancelled) return;
        const reader = new BrowserQRCodeReader();
        const started = await reader.decodeFromVideoDevice(
          undefined,
          videoRef.current ?? undefined,
          (result, _error, loopControls) => {
            if (!result || decoded) return;
            decoded = true;
            loopControls.stop();
            onCodeRef.current(result.getText());
          },
        );
        // Unmounted (or decoded) while the camera was starting: release it now.
        if (cancelled || decoded) {
          started.stop();
          return;
        }
        controls = started;
        setCamera('scanning');
      } catch {
        // NotAllowedError (permission refused), NotFoundError (no camera), or
        // no mediaDevices at all: the typed code takes over.
        if (cancelled) return;
        setCamera('unavailable');
        inputRef.current?.focus();
      }
    })();

    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  function submitTyped() {
    const raw = typed.trim();
    if (raw) onCode(raw);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ScanQrCode className="size-5" aria-hidden />
          Carte d’assuré
        </CardTitle>
        <CardDescription>
          Présentez le QR code affiché dans l’application patient devant la caméra. Il est valable
          deux minutes.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="bg-surface-container-high relative aspect-video w-full max-w-md overflow-hidden rounded-lg">
          <video
            ref={videoRef}
            className="size-full object-cover"
            muted
            playsInline
            aria-label="Aperçu de la caméra"
          />
          {camera !== 'scanning' && (
            <div className="text-muted-foreground absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center">
              {camera === 'starting' ? (
                <p className="text-body-sm">Ouverture de la caméra…</p>
              ) : (
                <>
                  <CameraOff className="size-6" aria-hidden />
                  <p className="text-body-sm" role="status">
                    Caméra indisponible : saisissez le code.
                  </p>
                </>
              )}
            </div>
          )}
        </div>

        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            submitTyped();
          }}
        >
          <Label htmlFor="member-code" className="flex items-center gap-2">
            <Keyboard className="size-4" aria-hidden />
            Ou saisissez le code complet
          </Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="member-code"
              ref={inputRef}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              placeholder="doctoli:member:…"
              autoComplete="off"
              spellCheck={false}
              className="font-mono"
            />
            <Button type="submit" disabled={!typed.trim()}>
              Vérifier les droits
            </Button>
          </div>
        </form>

        {demoMembers && demoMembers.length > 0 && (
          <div className="border-border flex flex-col gap-2 border-t pt-4">
            <p className="text-label-xs text-muted-foreground uppercase">
              Démonstration — générer un code récent
            </p>
            <div className="flex flex-wrap gap-2">
              {demoMembers.map((member) => (
                <Button
                  key={member.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setTyped(
                      encodeMemberQr({
                        memberId: member.id,
                        beneficiaryId: member.beneficiaries[0].id,
                        issuedAt: Date.now(),
                        nonce: Math.random().toString(36).slice(2, 10),
                      }),
                    );
                    inputRef.current?.focus();
                  }}
                >
                  {member.beneficiaries[0].fullName}
                </Button>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
