import React, { useState, useEffect, useMemo } from 'react';
import { 
  PlusCircle, 
  Trash2, 
  DollarSign, 
  TrendingUp, 
  PieChart as PieIcon, 
  Tag, 
  Calendar,
  Sparkles,
  Loader2,
  AlertCircle,
  Download,
  Filter,
  Target
} from 'lucide-react';
import { 
  Chart as ChartJS, 
  ArcElement, 
  Tooltip, 
  Legend, 
  CategoryScale, 
  LinearScale, 
  BarElement, 
  Title 
} from 'chart.js';
import { Doughnut, Bar } from 'react-chartjs-2';

ChartJS.register(
  ArcElement, 
  Tooltip, 
  Legend, 
  CategoryScale, 
  LinearScale, 
  BarElement, 
  Title
);
const BACKEND_URL = 'https://smart-expense-tracker-8k54.onrender.com';

const CATEGORIES = [
  'Food & Dining',
  'Transportation',
  'Shopping',
  'Subscriptions',
  'Utilities',
  'Books & Education',
  'Entertainment',
  'Health',
  'Miscellaneous'
];

export default function App() {
  const [expenses, setExpenses] = useState([]);
  const [aiPrompt, setAiPrompt] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [insights, setInsights] = useState(null);
  const [loadingInsights, setLoadingInsights] = useState(false);

  // Filter States
  const [selectedMonth, setSelectedMonth] = useState('ALL'); // 'ALL' or 'YYYY-MM'
  const [selectedCategory, setSelectedCategory] = useState('ALL');

  // Budget State (stored in localStorage)
  const [budgetLimit, setBudgetLimit] = useState(() => {
    return Number(localStorage.getItem('monthly_budget')) || 15000;
  });
  const [isEditingBudget, setIsEditingBudget] = useState(false);
  const [tempBudget, setTempBudget] = useState(budgetLimit);

  // Manual Form State
  const [form, setForm] = useState({
    raw_text: '',
    amount: '',
    merchant: '',
    category: 'Food & Dining',
    description: '',
    date: new Date().toISOString().split('T')[0]
  });

  // Fetch expenses from Backend
  const fetchExpenses = async () => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/expenses`);
      const data = await res.json();
      if (data.success) {
        setExpenses(data.data);
      }
    } catch (err) {
      console.error('Error fetching expenses:', err);
    }
  };

  useEffect(() => {
    fetchExpenses();
  }, []);

  // Save budget to localStorage
  const handleSaveBudget = (e) => {
    e.preventDefault();
    setBudgetLimit(Number(tempBudget));
    localStorage.setItem('monthly_budget', tempBudget);
    setIsEditingBudget(false);
  };

  // AI Quick Add via Natural Language
  const handleAiParse = async (e) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;

    setIsAiLoading(true);
    try {
      const res = await fetch(`${BACKEND_URL}/api/expenses/parse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: aiPrompt })
      });
      const data = await res.json();

      if (data.success) {
        const parsed = data.data;
        const saveRes = await fetch(`${BACKEND_URL}/api/expenses`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            raw_text: aiPrompt,
            amount: parsed.amount,
            merchant: parsed.merchant || 'General',
            category: parsed.category || 'Miscellaneous',
            description: parsed.description || aiPrompt,
            date: new Date().toISOString()
          })
        });

        if (saveRes.ok) {
          setAiPrompt('');
          fetchExpenses();
        }
      }
    } catch (err) {
      console.error('Failed to parse with AI:', err);
    } finally {
      setIsAiLoading(false);
    }
  };

  // Manual Add Expense
  const handleManualAdd = async (e) => {
    e.preventDefault();
    if (!form.amount || !form.category) return;

    try {
      const res = await fetch(`${BACKEND_URL}/api/expenses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });

      if (res.ok) {
        setForm({
          raw_text: '',
          amount: '',
          merchant: '',
          category: 'Food & Dining',
          description: '',
          date: new Date().toISOString().split('T')[0]
        });
        fetchExpenses();
      }
    } catch (err) {
      console.error('Error adding expense:', err);
    }
  };

  // Delete Expense
  const handleDelete = async (id) => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/expenses/${id}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        fetchExpenses();
      }
    } catch (err) {
      console.error('Error deleting expense:', err);
    }
  };

  // Fetch AI Financial Insights
  const generateInsights = async () => {
    setLoadingInsights(true);
    try {
      const res = await fetch(`${BACKEND_URL}/api/insights`);
      const data = await res.json();
      if (data.success) {
        setInsights(data.data);
      }
    } catch (err) {
      console.error('Error getting insights:', err);
    } finally {
      setLoadingInsights(false);
    }
  };

  // Extract unique months from expense history for filter dropdown
  const availableMonths = useMemo(() => {
    const months = new Set();
    expenses.forEach((e) => {
      if (e.date) {
        months.add(e.date.slice(0, 7)); // 'YYYY-MM'
      }
    });
    return Array.from(months).sort().reverse();
  }, [expenses]);

  // Filtered Expenses
  const filteredExpenses = useMemo(() => {
    return expenses.filter((item) => {
      const matchMonth = selectedMonth === 'ALL' || (item.date && item.date.startsWith(selectedMonth));
      const matchCategory = selectedCategory === 'ALL' || item.category === selectedCategory;
      return matchMonth && matchCategory;
    });
  }, [expenses, selectedMonth, selectedCategory]);

  // Metrics Calculations
  const totalSpend = useMemo(() => 
    filteredExpenses.reduce((acc, curr) => acc + Number(curr.amount || 0), 0), 
    [filteredExpenses]
  );

  const categoryTotals = useMemo(() => {
    return CATEGORIES.reduce((acc, cat) => {
      acc[cat] = filteredExpenses
        .filter(e => e.category === cat)
        .reduce((sum, e) => sum + Number(e.amount || 0), 0);
      return acc;
    }, {});
  }, [filteredExpenses]);

  const activeCategories = CATEGORIES.filter(cat => categoryTotals[cat] > 0);

  // Category Doughnut Data
  const doughnutData = {
    labels: activeCategories,
    datasets: [
      {
        data: activeCategories.map(cat => categoryTotals[cat]),
        backgroundColor: [
          '#6366F1', '#EC4899', '#F59E0B', '#10B981', 
          '#3B82F6', '#8B5CF6', '#14B8A6', '#F43F5E', '#64748B'
        ],
        borderWidth: 1,
      },
    ],
  };

  // Bar Chart Data (Daily breakdown of current filtered list)
  const barChartData = useMemo(() => {
    const dailyMap = {};
    filteredExpenses.forEach((exp) => {
      const day = exp.date ? exp.date.split('T')[0] : 'Unknown';
      dailyMap[day] = (dailyMap[day] || 0) + Number(exp.amount);
    });

    const sortedDays = Object.keys(dailyMap).sort();
    return {
      labels: sortedDays,
      datasets: [
        {
          label: 'Daily Spend (₹)',
          data: sortedDays.map(d => dailyMap[d]),
          backgroundColor: '#6366F1',
          borderRadius: 6,
        }
      ]
    };
  }, [filteredExpenses]);

  // Budget Progress Calculations
  const budgetProgress = Math.min((totalSpend / (budgetLimit || 1)) * 100, 100);
  const isNearBudget = budgetProgress >= 80 && budgetProgress < 100;
  const isOverBudget = totalSpend > budgetLimit;

  // Feature 4: CSV Export Function
  const exportToCSV = () => {
    if (filteredExpenses.length === 0) return alert('No data to export!');

    const headers = ['ID', 'Merchant/Item', 'Amount (INR)', 'Category', 'Description', 'Date'];
    const rows = filteredExpenses.map(e => [
      e.id,
      `"${e.merchant || e.raw_text}"`,
      e.amount,
      `"${e.category}"`,
      `"${e.description || ''}"`,
      `"${e.date}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `expenses_${selectedMonth}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Header */}
        <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-800 pb-5">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-white flex items-center gap-2">
              ⚡ Smart Expense Tracker
            </h1>
            <p className="text-sm text-slate-400">AI-Powered Natural Language Analytics & Budget Management</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={exportToCSV}
              className="flex items-center gap-2 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-lg text-sm font-medium transition"
            >
              <Download className="w-4 h-4 text-slate-400" /> Export CSV
            </button>

            <button
              onClick={generateInsights}
              disabled={loadingInsights}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-sm font-medium transition shadow-lg shadow-indigo-600/30"
            >
              {loadingInsights ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {loadingInsights ? 'Analyzing...' : 'Generate AI Insights'}
            </button>
          </div>
        </header>

        {/* Feature 3: Budget Alert & Tracker Bar */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm space-y-3">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-2">
              <Target className="w-5 h-5 text-indigo-400" />
              <span className="text-sm font-semibold text-white">Monthly Budget Target</span>
              {isOverBudget && (
                <span className="px-2 py-0.5 text-xs bg-rose-500/20 text-rose-400 border border-rose-500/30 rounded font-semibold">
                  ⚠️ Budget Exceeded!
                </span>
              )}
              {isNearBudget && (
                <span className="px-2 py-0.5 text-xs bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded font-semibold">
                  ⚠️ 80% Limit Reached
                </span>
              )}
            </div>

            {isEditingBudget ? (
              <form onSubmit={handleSaveBudget} className="flex items-center gap-2">
                <input
                  type="number"
                  value={tempBudget}
                  onChange={(e) => setTempBudget(e.target.value)}
                  className="w-28 px-2 py-1 bg-slate-800 border border-slate-700 rounded text-sm text-white focus:outline-none"
                  autoFocus
                />
                <button type="submit" className="text-xs bg-indigo-600 px-3 py-1.5 rounded font-medium">Save</button>
              </form>
            ) : (
              <button 
                onClick={() => setIsEditingBudget(true)} 
                className="text-xs text-slate-400 hover:text-indigo-400 underline"
              >
                Cap: ₹{budgetLimit.toLocaleString()} (Edit)
              </button>
            )}
          </div>

          {/* Progress Bar */}
          <div className="w-full bg-slate-800 rounded-full h-3 overflow-hidden">
            <div 
              className={`h-full transition-all duration-500 ${
                isOverBudget ? 'bg-rose-500' : isNearBudget ? 'bg-amber-500' : 'bg-indigo-500'
              }`}
              style={{ width: `${budgetProgress}%` }}
            />
          </div>
          <div className="flex justify-between text-xs text-slate-400">
            <span>Spent: <b className="text-slate-200">₹{totalSpend.toFixed(2)}</b></span>
            <span>Remaining: <b className="text-slate-200">₹{Math.max(0, budgetLimit - totalSpend).toFixed(2)}</b></span>
          </div>
        </div>

        {/* AI Natural Language Quick Input */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg">
          <h2 className="text-xs font-semibold text-indigo-400 uppercase tracking-wider mb-2 flex items-center gap-2">
            <Sparkles className="w-4 h-4" /> Quick Add via Gemini AI
          </h2>
          <form onSubmit={handleAiParse} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              placeholder="e.g. 350 swiggy biryani, 2000 metro smartcard recharge, 450 cinema..."
              className="flex-1 px-4 py-3 bg-slate-950 border border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm text-white placeholder-slate-500"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
            />
            <button
              type="submit"
              disabled={isAiLoading || !aiPrompt}
              className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-medium rounded-lg text-sm flex items-center justify-center gap-2 transition"
            >
              {isAiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <PlusCircle className="w-4 h-4" />}
              {isAiLoading ? 'Parsing...' : 'AI Auto-Add'}
            </button>
          </form>
        </div>

        {/* AI Insights Card (Conditional) */}
        {insights && (
          <div className="bg-gradient-to-r from-indigo-950/60 to-purple-950/60 border border-indigo-500/30 rounded-xl p-5 shadow-md space-y-3">
            <h3 className="text-sm font-semibold text-indigo-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-indigo-400" /> AI Financial Leak Detection
            </h3>
            <p className="text-slate-200 text-sm font-medium">{insights.money_leak}</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
              {insights.saving_tips?.map((tip, idx) => (
                <div key={idx} className="bg-slate-900/60 border border-indigo-900/50 p-3 rounded-lg text-xs text-slate-300">
                  💡 {tip}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Feature 1: Filter Bar Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/80 border border-slate-800 p-4 rounded-xl">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-300">
            <Filter className="w-4 h-4 text-indigo-400" /> Filter Spending:
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Month Filter */}
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="ALL">All Months</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>

            {/* Category Filter */}
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="ALL">All Categories</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Metrics Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-slate-900 border border-slate-800 p-5 rounded-xl flex items-center gap-4">
            <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-lg">
              <DollarSign className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase">Filtered Total</p>
              <p className="text-2xl font-bold text-white">₹{totalSpend.toFixed(2)}</p>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 p-5 rounded-xl flex items-center gap-4">
            <div className="p-3 bg-indigo-500/10 text-indigo-400 rounded-lg">
              <TrendingUp className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase">Transactions</p>
              <p className="text-2xl font-bold text-white">{filteredExpenses.length}</p>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 p-5 rounded-xl flex items-center gap-4">
            <div className="p-3 bg-amber-500/10 text-amber-400 rounded-lg">
              <PieIcon className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase">Top Category</p>
              <p className="text-lg font-bold text-white">
                {activeCategories.length > 0 ? activeCategories[0] : 'None'}
              </p>
            </div>
          </div>
        </div>

        {/* Feature 2: Visual Charts Row (Doughnut + Bar Trend) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Category Breakdown (Doughnut) */}
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl flex flex-col justify-between">
            <h2 className="text-base font-semibold text-white mb-2">Category Spending Breakdown</h2>
            <div className="h-64 flex items-center justify-center">
              {activeCategories.length > 0 ? (
                <Doughnut 
                  data={doughnutData} 
                  options={{ 
                    responsive: true, 
                    maintainAspectRatio: false,
                    plugins: { 
                      legend: { 
                        position: 'bottom',
                        labels: { color: '#94A3B8', font: { size: 11 } }
                      } 
                    } 
                  }} 
                />
              ) : (
                <p className="text-sm text-slate-500">No category data matching filter.</p>
              )}
            </div>
          </div>

          {/* Daily Trend (Bar Chart) */}
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl flex flex-col justify-between">
            <h2 className="text-base font-semibold text-white mb-2">Spending Timeline (Daily)</h2>
            <div className="h-64 flex items-center justify-center">
              {barChartData.labels.length > 0 ? (
                <Bar 
                  data={barChartData} 
                  options={{ 
                    responsive: true, 
                    maintainAspectRatio: false,
                    plugins: { 
                      legend: { display: false } 
                    },
                    scales: {
                      x: { ticks: { color: '#94A3B8', font: { size: 10 } }, grid: { display: false } },
                      y: { ticks: { color: '#94A3B8', font: { size: 10 } }, grid: { color: '#1E293B' } }
                    }
                  }} 
                />
              ) : (
                <p className="text-sm text-slate-500">No trend data matching filter.</p>
              )}
            </div>
          </div>
        </div>

        {/* Workspace: Manual Add Form & Transaction History */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Manual Entry Form */}
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl space-y-4">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <PlusCircle className="w-4 h-4 text-indigo-400" /> Manual Expense Entry
            </h2>
            <form onSubmit={handleManualAdd} className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Merchant / Description</label>
                <input
                  type="text"
                  placeholder="e.g. Starbucks Coffee"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  value={form.merchant}
                  onChange={(e) => setForm({ ...form, merchant: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    required
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Category</label>
                  <select
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Date</label>
                <input
                  type="date"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg text-sm transition mt-2"
              >
                Add Transaction
              </button>
            </form>
          </div>

          {/* Transaction History List */}
          <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-xl overflow-hidden flex flex-col justify-between">
            <div className="p-4 border-b border-slate-800 flex justify-between items-center">
              <h2 className="text-sm font-semibold text-white uppercase tracking-wider">Transaction Records</h2>
              <span className="text-xs text-slate-400">{filteredExpenses.length} showing</span>
            </div>

            <div className="divide-y divide-slate-800/60 max-h-80 overflow-y-auto">
              {filteredExpenses.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">No matching expense records found.</div>
              ) : (
                filteredExpenses.map((expense) => (
                  <div key={expense.id} className="p-4 flex items-center justify-between hover:bg-slate-800/50 transition">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 bg-slate-800 text-indigo-400 rounded-lg">
                        <Tag className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-white">{expense.merchant || expense.raw_text}</p>
                        <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-medium">
                            {expense.category}
                          </span>
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3" /> {expense.date ? expense.date.split('T')[0] : 'Today'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <span className="text-sm font-bold text-emerald-400">
                        ₹{Number(expense.amount).toFixed(2)}
                      </span>
                      <button
                        onClick={() => handleDelete(expense.id)}
                        className="text-slate-500 hover:text-rose-400 transition p-1"
                        title="Delete record"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}