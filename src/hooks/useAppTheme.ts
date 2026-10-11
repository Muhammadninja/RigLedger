import { darkColors, lightColors, type AppColors } from '../constants/Colors';
import { useExpenseStore } from '../store/expenseStore';

export function useAppTheme(): { C: AppColors; isDark: boolean } {
    const theme = useExpenseStore((s) => s.appSettings.theme);
    const isDark = theme === 'dark';
    return { C: isDark ? darkColors : lightColors, isDark };
}
