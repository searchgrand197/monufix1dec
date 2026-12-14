import { Autocomplete, Box, TextField, Typography } from "@mui/material";
import { useLocalDebouncedInput } from "@/hooks/useLocalDebouncedInput";

export type MobileProductOption = {
  id: number;
  name: string;
  code: string;
  stockText?: string;
  priceText?: string;
  isLowStock?: boolean;
};

type Props = {
  productSearch: string;
  options: MobileProductOption[];
  onProductSearchChange: (value: string) => void;
  onSelectProduct: (productId: number) => void;
  onQuickAddProduct?: (name: string) => void;
  productSearchInputRef?: React.Ref<HTMLInputElement>;
  showLowStock?: boolean;
};

/** Owns local input state so typing does not re-render the whole billing page. */
export default function MobileBillingProductSearch({
  productSearch,
  options,
  onProductSearchChange,
  onSelectProduct,
  onQuickAddProduct,
  productSearchInputRef,
  showLowStock = false,
}: Props) {
  const { value: inputValue, setInputValue } = useLocalDebouncedInput(
    productSearch,
    onProductSearchChange,
    200
  );

  const trimmed = inputValue.trim();
  const list = options.length ? options.slice() : [];
  if (trimmed) {
    const query = trimmed.toLowerCase();
    const exactMatch = options.some((p) => p.name.toLowerCase() === query);
    if (!exactMatch) {
      list.push({
        id: -9999,
        name: `+ Add "${trimmed}" as new product`,
        code: "QUICK_ADD",
        stockText: "",
        priceText: "",
        isLowStock: false,
      });
    }
  }

  return (
    <Autocomplete
      size="small"
      fullWidth
      openOnFocus
      options={list}
      getOptionLabel={(option) => option.name}
      inputValue={inputValue}
      onInputChange={(_, value, reason) => {
        if (reason === "reset") return;
        setInputValue(value);
      }}
      clearOnBlur={false}
      filterOptions={(opts) => opts}
      onChange={(_, option) => {
        if (!option) return;
        if (option.id === -9999) {
          onQuickAddProduct?.(inputValue);
        } else {
          onSelectProduct(option.id);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && list.length > 0) {
          e.preventDefault();
          const first = list[0];
          if (first.id === -9999) onQuickAddProduct?.(inputValue);
          else onSelectProduct(first.id);
        }
      }}
      renderOption={(props, option) => {
        if (option.id === -9999) {
          return (
            <Box component="li" {...props} key={option.id} sx={{ py: 1.5, px: 2, color: "primary.main" }}>
              <Typography variant="body2" color="primary" fontWeight={700}>
                {option.name}
              </Typography>
            </Box>
          );
        }
        return (
          <Box component="li" {...props} key={option.id} sx={{ py: 1 }}>
            <Box sx={{ width: "100%" }}>
              <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
                <Typography variant="body2" fontWeight={700}>
                  {option.name}
                </Typography>
                {option.priceText ? (
                  <Typography variant="body2" fontWeight={700} color="primary.main">
                    {option.priceText}
                  </Typography>
                ) : null}
              </Box>
              <Box sx={{ display: "flex", justifyContent: "space-between", mt: 0.25 }}>
                <Typography variant="caption" color="text.secondary">
                  {option.code}
                </Typography>
                {option.stockText ? (
                  <Typography
                    variant="caption"
                    color={showLowStock && option.isLowStock ? "error.main" : "success.main"}
                    fontWeight={600}
                  >
                    {option.stockText}
                  </Typography>
                ) : null}
              </Box>
            </Box>
          </Box>
        );
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          variant="outlined"
          placeholder="Search product…"
          inputRef={productSearchInputRef}
        />
      )}
    />
  );
}
