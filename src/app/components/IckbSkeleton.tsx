import React from "react";
import { IckbStep } from "./IckbStep";

const bar = "rounded bg-gray-700";

export function IckbCompletedRowsSkeleton() {
  return (
    <div className="grid gap-2 animate-pulse">
      {[0, 1, 2].map((i) => (
        <div key={i} className="rounded-lg bg-gray-800/50 px-3 py-2">
          <div className="flex h-5 max-[389px]:h-4 items-center justify-between">
            <div className={`h-3 w-28 ${bar}`} />
            <div className={`h-3 w-32 ${bar}`} />
          </div>
          <div className="mt-0.5 flex h-6 items-center">
            <div className={`h-4 w-24 ${bar}`} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function IckbFormSkeleton() {
  return (
    <>
      <div className="contents lg:flex lg:flex-col lg:flex-1">
        <div className="bg-gray-800 rounded-lg p-4 sm:p-6">
          <IckbStep n={1} className="mb-4 lg:-mt-2" />
          <div className="animate-pulse">
            <div className="mb-4 rounded-lg border border-white/10 bg-gray-900 p-1">
              <div className="h-12 w-1/2 rounded-md bg-gray-700" />
            </div>
            <div className="mb-2 flex h-6 items-center justify-end">
              <div className={`h-4 w-36 ${bar}`} />
            </div>
            <div className="h-[50px] rounded bg-white/5" />
            <div className="flex flex-col items-center pt-4 pb-3">
              <div className="flex h-6 items-center">
                <div className={`h-4 w-24 ${bar}`} />
              </div>
              <div className="flex h-9 max-[389px]:h-8 items-center">
                <div className={`h-7 w-44 ${bar}`} />
              </div>
            </div>
            <div className="h-12 rounded-lg bg-gray-700" />
            <div className="mt-6 mb-4 flex flex-col sm:flex-row sm:justify-between">
              <div className="flex h-7 items-center">
                <div className={`h-5 w-48 ${bar}`} />
              </div>
              <div className="flex h-7 items-center self-end sm:self-auto">
                <div className={`h-5 w-16 ${bar}`} />
              </div>
            </div>
            <div className="h-[140px] sm:h-36 rounded bg-white/5" />
            <div className="mt-2 space-y-2 py-1">
              <div className={`h-3 w-full ${bar}`} />
              <div className={`h-3 w-2/3 ${bar}`} />
            </div>
            <div className="mt-3 border-t border-white/20 pt-3 space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex h-6 items-center justify-between">
                  <div className={`h-4 w-14 ${bar}`} />
                  <div className={`h-4 w-10 ${bar}`} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="contents lg:flex lg:flex-col lg:flex-1 lg:space-y-6 2xl:contents">
        <div className="bg-gray-900 rounded-lg p-4 flex flex-col">
          <IckbStep n={2} className="mb-4" />
          <div className="animate-pulse">
            <div className="h-14 rounded-lg bg-gray-800" />
            <div className="flex flex-col items-center pt-4 pb-3">
              <div className="flex h-6 items-center">
                <div className={`h-4 w-24 ${bar}`} />
              </div>
              <div className="flex h-9 max-[389px]:h-8 items-center">
                <div className={`h-7 w-44 ${bar}`} />
              </div>
              <div className="flex h-9 max-[389px]:h-8 items-center">
                <div className={`h-7 w-36 ${bar}`} />
              </div>
            </div>
            <div className="h-12 rounded-lg bg-gray-700" />
            <div className="mt-4 flex h-6 items-center justify-between sm:px-2">
              <div className={`h-4 w-24 ${bar}`} />
              <div className={`h-4 w-28 ${bar}`} />
            </div>
          </div>
        </div>
        <div className="bg-gray-900 rounded-lg p-4 flex flex-col">
          <IckbStep n={3} className="mb-4" />
          <IckbCompletedRowsSkeleton />
        </div>
      </div>
    </>
  );
}
