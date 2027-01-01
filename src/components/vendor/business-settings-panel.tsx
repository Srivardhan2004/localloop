"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Plus, Save } from "lucide-react";
import { AccountDataControlsCard } from "@/components/account/account-danger-card";
import { VendorWhatsAppCard } from "@/components/vendor/vendor-whatsapp-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { UserBusinessSummary } from "@/lib/auth/rbac";

export interface BranchItem {
  id: string;
  name: string;
  address: string | null;
  phone_e164: string | null;
  is_primary: boolean;
  is_active: boolean;
}

const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

function buildInitialHours(
  existing: Record<string, { open: string; close: string; closed: boolean }>
) {
  const result: Record<string, { open: string; close: string; closed: boolean }> = {};
  for (const day of DAYS) {
    result[day] = existing[day] ?? {
      open: "09:00",
      close: "21:00",
      closed: false,
    };
  }
  return result;
}

export function BusinessSettingsPanel({
  business,
  initialBranches,
}: {
  business: UserBusinessSummary;
  initialBranches: BranchItem[];
}) {
  const router = useRouter();

  const [name, setName] = useState(business.name);
  const [description, setDescription] = useState(business.description ?? "");
  const [phone, setPhone] = useState(business.phone_e164);
  const [city, setCity] = useState(business.city ?? "");
  const [state, setState] = useState(business.state ?? "");
  const [pincode, setPincode] = useState(business.pincode ?? "");
  const [address, setAddress] = useState(business.address ?? "");
  const [operatingHours, setOperatingHours] = useState(() =>
    buildInitialHours(business.operating_hours ?? {})
  );
  const [taxEnabled, setTaxEnabled] = useState(
    business.settings?.tax_enabled ?? false
  );
  const [loyaltyEnabled, setLoyaltyEnabled] = useState(
    business.settings?.loyalty_enabled ?? true
  );
  const [upiId, setUpiId] = useState(business.settings?.upi_id ?? "");
  const [upiQrImage, setUpiQrImage] = useState(
    business.settings?.upi_qr_image ?? ""
  );
  const [customReceiptNote, setCustomReceiptNote] = useState(
    business.settings?.custom_receipt_note ?? ""
  );
  const [enabledModules, setEnabledModules] = useState<Record<string, boolean>>(
    business.settings?.enabled_modules ?? {}
  );

  const [branches, setBranches] = useState<BranchItem[]>(initialBranches);
  const [newBranchName, setNewBranchName] = useState("");
  const [newBranchAddress, setNewBranchAddress] = useState("");
  const [newBranchPhone, setNewBranchPhone] = useState("");

  const [saving, setSaving] = useState(false);
  const [addingBranch, setAddingBranch] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setSaving(true);

    try {
      const res = await fetch("/api/vendor/business", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description,
          phone,
          city,
          state,
          pincode,
          address,
          operatingHours,
          taxEnabled,
          loyaltyEnabled,
          upiId,
          upiQrImage,
          customReceiptNote,
          enabledModules,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to save settings.");
        return;
      }

      setMessage("Business profile, hours, and module settings saved.");
      router.refresh();
    } catch {
      setError("Network error saving settings.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddBranch(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setAddingBranch(true);

    try {
      const res = await fetch("/api/vendor/branches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newBranchName,
          address: newBranchAddress,
          phone: newBranchPhone,
        }),
      });
      const data = (await res.json()) as { branch?: BranchItem; error?: string };
      if (!res.ok || !data.branch) {
        setError(data.error ?? "Failed to add branch.");
        return;
      }

      setBranches((prev) => [...prev, data.branch!]);
      setNewBranchName("");
      setNewBranchAddress("");
      setNewBranchPhone("");
      setMessage("New branch added.");
      router.refresh();
    } catch {
      setError("Network error adding branch.");
    } finally {
      setAddingBranch(false);
    }
  }

  async function toggleBranchStatus(branch: BranchItem) {
    setError(null);
    const res = await fetch(`/api/vendor/branches/${branch.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !branch.is_active }),
    });
    const data = (await res.json()) as { branch?: BranchItem; error?: string };
    if (res.ok && data.branch) {
      setBranches((prev) =>
        prev.map((b) => (b.id === branch.id ? data.branch! : b))
      );
      router.refresh();
    } else {
      setError(data.error ?? "Could not update branch.");
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {message && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      <VendorWhatsAppCard />

      <form onSubmit={handleSaveProfile} className="space-y-6">
        <Card>
          <CardHeader>
            <h2 className="font-semibold">Business Profile</h2>
            <p className="text-xs text-slate-500">
              Category: {business.category_name ?? "Local Business"}
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Business name</label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Business phone</label>
                <Input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">Description</label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What your business offers..."
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">City / Town</label>
                <Input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">State</label>
                <Input
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  placeholder="e.g. Telangana"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Pincode</label>
                <Input
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  placeholder="505326"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">
                Business UPI ID (for POS QR Payment)
              </label>
              <Input
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="e.g., yourshop@okaxis or 9000000002@ybl"
              />
              <p className="text-[11px] text-slate-500">
                Shown as a scannable UPI QR code on POS checkout and customer
                receipts for both you and your staff.
              </p>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/40">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="text-sm font-medium">
                    Upload Custom Merchant QR Image (Optional)
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Upload your PhonePe / GPay / Paytm / BharatPe QR image (PNG,
                    JPG, WEBP up to 300 KB). Shown to both you and staff at POS
                    payment!
                  </p>
                </div>
                {upiQrImage && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setUpiQrImage("")}
                  >
                    Remove QR Image
                  </Button>
                )}
              </div>

              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (file.size > 300 * 1024) {
                    setError(
                      "QR image must be under 300 KB. Please upload a cropped PNG/JPG."
                    );
                    return;
                  }
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === "string") {
                      setError(null);
                      setUpiQrImage(reader.result);
                    }
                  };
                  reader.readAsDataURL(file);
                }}
                className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-600 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-indigo-700"
              />

              {upiQrImage && (
                <div className="pt-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={upiQrImage}
                    alt="Uploaded Merchant Payment QR"
                    className="h-36 w-36 rounded-xl border border-slate-300 bg-white object-contain p-1.5"
                  />
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">
                Default Receipt Greeting / Offer Message (Optional)
              </label>
              <textarea
                rows={2}
                maxLength={400}
                value={customReceiptNote}
                onChange={(e) => setCustomReceiptNote(e.target.value)}
                placeholder="e.g., Thank you for visiting! Show this receipt on your next visit for 10% OFF or double loyalty points."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              <p className="text-[11px] text-slate-500">
                Printed at the bottom of digital/paper bills and included in SMS,
                WhatsApp & Email receipts. You can also customize it per bill in POS.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">Full address</label>
              <Input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Shop number, street, landmark"
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="font-semibold">Operating Hours</h2>
            <p className="text-xs text-slate-500">
              Shown to customers when your business is approved
            </p>
          </CardHeader>
          <CardContent className="space-y-2">
            {DAYS.map((day) => {
              const entry = operatingHours[day];
              return (
                <div
                  key={day}
                  className="grid grid-cols-12 items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-800"
                >
                  <span className="col-span-4 font-medium sm:col-span-3">
                    {day}
                  </span>
                  <div className="col-span-5 flex items-center gap-2 sm:col-span-6">
                    <Input
                      type="time"
                      value={entry.open}
                      disabled={entry.closed}
                      onChange={(e) =>
                        setOperatingHours((prev) => ({
                          ...prev,
                          [day]: { ...prev[day], open: e.target.value },
                        }))
                      }
                      className="h-8 text-xs"
                    />
                    <span className="text-xs text-slate-400">to</span>
                    <Input
                      type="time"
                      value={entry.close}
                      disabled={entry.closed}
                      onChange={(e) =>
                        setOperatingHours((prev) => ({
                          ...prev,
                          [day]: { ...prev[day], close: e.target.value },
                        }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <label className="col-span-3 flex items-center justify-end gap-1.5 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={entry.closed}
                      onChange={(e) =>
                        setOperatingHours((prev) => ({
                          ...prev,
                          [day]: { ...prev[day], closed: e.target.checked },
                        }))
                      }
                    />
                    Closed
                  </label>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="font-semibold">Modules & Preferences</h2>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={loyaltyEnabled}
                  onChange={(e) => setLoyaltyEnabled(e.target.checked)}
                />
                Enable Customer Loyalty & QR Rewards
              </label>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={taxEnabled}
                  onChange={(e) => setTaxEnabled(e.target.checked)}
                />
                Enable GST / Tax Calculation on Bills
              </label>
            </div>

            {Object.keys(enabledModules).length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium uppercase text-slate-500">
                  Category Modules
                </p>
                <div className="flex flex-wrap gap-3">
                  {Object.entries(enabledModules).map(([key, val]) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-800 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(val)}
                        onChange={(e) =>
                          setEnabledModules((prev) => ({
                            ...prev,
                            [key]: e.target.checked,
                          }))
                        }
                      />
                      <span className="capitalize">{key.replace(/_/g, " ")}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <Button type="submit" disabled={saving}>
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Business Configuration"}
            </Button>
          </CardContent>
        </Card>
      </form>

      {/* Branches Section */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">Branches ({branches.length})</h2>
          <p className="text-xs text-slate-500">
            Add multiple locations and assign employees to specific branches
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            {branches.map((branch) => (
              <div
                key={branch.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{branch.name}</span>
                    {branch.is_primary && <Badge variant="info">Primary</Badge>}
                    <Badge variant={branch.is_active ? "success" : "default"}>
                      {branch.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500">
                    {branch.address || "No address"} ·{" "}
                    {branch.phone_e164 || "No phone"}
                  </p>
                </div>
                {!branch.is_primary && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => toggleBranchStatus(branch)}
                  >
                    {branch.is_active ? "Deactivate" : "Activate"}
                  </Button>
                )}
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddBranch}
            className="grid gap-3 rounded-xl border border-dashed border-slate-300 p-4 sm:grid-cols-4 dark:border-slate-700"
          >
            <Input
              placeholder="Branch name (e.g. Bus Stand)"
              value={newBranchName}
              onChange={(e) => setNewBranchName(e.target.value)}
              required
            />
            <Input
              placeholder="Branch address"
              value={newBranchAddress}
              onChange={(e) => setNewBranchAddress(e.target.value)}
            />
            <Input
              placeholder="Mobile (optional)"
              value={newBranchPhone}
              onChange={(e) => setNewBranchPhone(e.target.value)}
            />
            <Button type="submit" disabled={addingBranch}>
              <Plus className="h-4 w-4" />
              {addingBranch ? "Adding..." : "Add Branch"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <AccountDataControlsCard allowExport={true} />
    </div>
  );
}
