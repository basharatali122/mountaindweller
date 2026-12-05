import { useState, useEffect } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Plus, Pencil, Trash2, X } from "lucide-react";

interface PackageRow {
  id: string;
  name: string;
  description: string | null;
  price_pkr: number;
  level1_bonus: number;
  level2_bonus: number;
  lc_value: number;
  is_active: boolean;
  sort_order: number;
  created_at: string;
}

interface ProductOption {
  id: string;
  name: string;
  price: number;
}

interface KitContent {
  product_id: string;
  quantity: number;
}

const AdminPackages = () => {
  const { toast } = useToast();
  const [packages, setPackages] = useState<PackageRow[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [contentsByPackage, setContentsByPackage] = useState<Record<string, KitContent[]>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingPackage, setEditingPackage] = useState<PackageRow | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    price_pkr: "",
    level1_bonus: "",
    level2_bonus: "",
    lc_value: "",
    sort_order: "",
    is_active: true,
  });
  const [formContents, setFormContents] = useState<KitContent[]>([]);
  const [selectedProductId, setSelectedProductId] = useState("");

  useEffect(() => {
    fetchPackages();
    fetchProducts();
  }, []);

  const fetchPackages = async () => {
    try {
      const [pkgRes, contentsRes] = await Promise.all([
        supabase.from("packages").select("*").order("sort_order", { ascending: true }),
        supabase.from("package_products").select("package_id, product_id, quantity"),
      ]);
      if (pkgRes.error) throw pkgRes.error;
      setPackages((pkgRes.data || []) as PackageRow[]);

      const byPackage: Record<string, KitContent[]> = {};
      (contentsRes.data || []).forEach((row) => {
        byPackage[row.package_id] = [
          ...(byPackage[row.package_id] || []),
          { product_id: row.product_id, quantity: row.quantity },
        ];
      });
      setContentsByPackage(byPackage);
    } catch (error) {
      console.error("Error fetching packages:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchProducts = async () => {
    const { data } = await supabase
      .from("products")
      .select("id, name, price")
      .eq("is_active", true)
      .order("sort_order", { ascending: true });
    setProducts((data || []) as ProductOption[]);
  };

  const productName = (id: string) => products.find((p) => p.id === id)?.name || "Product";

  const contentsLabel = (pkgId: string) => {
    const contents = contentsByPackage[pkgId] || [];
    if (contents.length === 0) return "Bundle TBD";
    return contents
      .map((c) => (c.quantity > 1 ? `${productName(c.product_id)} × ${c.quantity}` : productName(c.product_id)))
      .join(", ");
  };

  const addContent = () => {
    if (!selectedProductId) return;
    if (formContents.some((c) => c.product_id === selectedProductId)) return;
    setFormContents([...formContents, { product_id: selectedProductId, quantity: 1 }]);
    setSelectedProductId("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const packageData = {
      name: formData.name.trim(),
      description: formData.description.trim() || null,
      price_pkr: parseInt(formData.price_pkr),
      level1_bonus: parseInt(formData.level1_bonus) || 0,
      level2_bonus: parseInt(formData.level2_bonus) || 0,
      lc_value: parseFloat(formData.lc_value) || 0,
      sort_order: parseInt(formData.sort_order) || 0,
      is_active: formData.is_active,
    };

    if (!packageData.name || !(packageData.price_pkr > 0)) {
      toast({ title: "Name and a positive price are required", variant: "destructive" });
      return;
    }

    try {
      let packageId = editingPackage?.id;
      if (editingPackage) {
        const { error } = await supabase
          .from("packages")
          .update(packageData)
          .eq("id", editingPackage.id);
        if (error) throw error;
        toast({ title: "Package updated successfully" });
      } else {
        const { data, error } = await supabase
          .from("packages")
          .insert(packageData)
          .select("id")
          .single();
        if (error) throw error;
        packageId = data.id;
        toast({ title: "Package created successfully" });
      }

      // Replace kit contents with the edited selection.
      if (packageId) {
        const { error: deleteError } = await supabase
          .from("package_products")
          .delete()
          .eq("package_id", packageId);
        if (deleteError) throw deleteError;
        if (formContents.length > 0) {
          const { error: insertError } = await supabase.from("package_products").insert(
            formContents.map((c) => ({
              package_id: packageId as string,
              product_id: c.product_id,
              quantity: Math.min(Math.max(c.quantity, 1), 100),
            })),
          );
          if (insertError) throw insertError;
        }
      }

      setIsDialogOpen(false);
      resetForm();
      fetchPackages();
    } catch (error) {
      console.error("Error saving package:", error);
      toast({ title: "Error saving package", variant: "destructive" });
    }
  };

  const handleEdit = (pkg: PackageRow) => {
    setEditingPackage(pkg);
    setFormData({
      name: pkg.name,
      description: pkg.description || "",
      price_pkr: pkg.price_pkr.toString(),
      level1_bonus: pkg.level1_bonus.toString(),
      level2_bonus: pkg.level2_bonus.toString(),
      lc_value: pkg.lc_value.toString(),
      sort_order: pkg.sort_order.toString(),
      is_active: pkg.is_active,
    });
    setFormContents(contentsByPackage[pkg.id] || []);
    setIsDialogOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this package?")) return;

    try {
      const { error } = await supabase.from("packages").delete().eq("id", id);
      if (error) throw error;
      toast({ title: "Package deleted" });
      fetchPackages();
    } catch (error) {
      toast({ title: "Error deleting package", variant: "destructive" });
    }
  };

  const resetForm = () => {
    setEditingPackage(null);
    setFormData({
      name: "",
      description: "",
      price_pkr: "",
      level1_bonus: "",
      level2_bonus: "",
      lc_value: "",
      sort_order: "",
      is_active: true,
    });
    setFormContents([]);
    setSelectedProductId("");
  };

  return (
    <AdminLayout title="Packages" description="Manage joining starter kits, bonuses, LC and kit contents">
      <div className="flex items-center justify-between mb-6">
        <Badge variant="outline">{packages.length} packages</Badge>
        <Dialog
          open={isDialogOpen}
          onOpenChange={(open) => {
            setIsDialogOpen(open);
            if (!open) resetForm();
          }}
        >
          <DialogTrigger asChild>
            <Button>
              <Plus className="w-4 h-4 mr-2" /> Add Package
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editingPackage ? "Edit Package" : "Add Package"}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Package Name *</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. 10K Plan"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Shown publicly on the kit card"
                  rows={2}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="price_pkr">Kit Price (PKR) *</Label>
                  <Input
                    id="price_pkr"
                    type="number"
                    min="1"
                    value={formData.price_pkr}
                    onChange={(e) => setFormData({ ...formData, price_pkr: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="lc_value">LC Value</Label>
                  <Input
                    id="lc_value"
                    type="number"
                    min="0"
                    step="0.5"
                    value={formData.lc_value}
                    onChange={(e) => setFormData({ ...formData, lc_value: e.target.value })}
                    placeholder="Price / 10000"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="level1_bonus">Level 1 Bonus (PKR)</Label>
                  <Input
                    id="level1_bonus"
                    type="number"
                    min="0"
                    value={formData.level1_bonus}
                    onChange={(e) => setFormData({ ...formData, level1_bonus: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="level2_bonus">Level 2 Bonus (PKR)</Label>
                  <Input
                    id="level2_bonus"
                    type="number"
                    min="0"
                    value={formData.level2_bonus}
                    onChange={(e) => setFormData({ ...formData, level2_bonus: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="sort_order">Sort Order</Label>
                  <Input
                    id="sort_order"
                    type="number"
                    value={formData.sort_order}
                    onChange={(e) => setFormData({ ...formData, sort_order: e.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Kit Contents (products included)</Label>
                <div className="flex gap-2">
                  <select
                    className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedProductId}
                    onChange={(e) => setSelectedProductId(e.target.value)}
                  >
                    <option value="">Select a product…</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — Rs. {p.price.toLocaleString()}
                      </option>
                    ))}
                  </select>
                  <Button type="button" variant="outline" onClick={addContent}>
                    Add
                  </Button>
                </div>
                {formContents.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No products attached yet. The kit shows “bundle being finalized” until contents
                    are added.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {formContents.map((c) => (
                      <li key={c.product_id} className="flex items-center gap-2 text-sm">
                        <span className="flex-1">{productName(c.product_id)}</span>
                        <Input
                          type="number"
                          min="1"
                          max="100"
                          className="w-20"
                          value={c.quantity}
                          onChange={(e) =>
                            setFormContents(
                              formContents.map((x) =>
                                x.product_id === c.product_id
                                  ? { ...x, quantity: parseInt(e.target.value) || 1 }
                                  : x,
                              ),
                            )
                          }
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            setFormContents(formContents.filter((x) => x.product_id !== c.product_id))
                          }
                        >
                          <X className="w-4 h-4" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex items-center gap-3">
                <Switch
                  checked={formData.is_active}
                  onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
                />
                <Label>Active (visible on the site)</Label>
              </div>

              <Button type="submit" className="w-full">
                {editingPackage ? "Update Package" : "Create Package"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Price</TableHead>
              <TableHead>L1 Bonus</TableHead>
              <TableHead>L2 Bonus</TableHead>
              <TableHead>LC</TableHead>
              <TableHead>Contents</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8">
                  Loading…
                </TableCell>
              </TableRow>
            ) : packages.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8">
                  No packages yet
                </TableCell>
              </TableRow>
            ) : (
              packages.map((pkg) => (
                <TableRow key={pkg.id}>
                  <TableCell className="font-medium">{pkg.name}</TableCell>
                  <TableCell>{pkg.price_pkr.toLocaleString()} PKR</TableCell>
                  <TableCell>{pkg.level1_bonus.toLocaleString()} PKR</TableCell>
                  <TableCell>{pkg.level2_bonus.toLocaleString()} PKR</TableCell>
                  <TableCell>{pkg.lc_value}</TableCell>
                  <TableCell className="max-w-[220px] truncate">{contentsLabel(pkg.id)}</TableCell>
                  <TableCell>
                    <Badge variant={pkg.is_active ? "default" : "secondary"}>
                      {pkg.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" onClick={() => handleEdit(pkg)}>
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => handleDelete(pkg.id)}>
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </AdminLayout>
  );
};

export default AdminPackages;
