'use client';

import { useState, useEffect } from 'react';
import { 
  Box, 
  Typography, 
  Card, 
  CardContent, 
  Grid, 
  CircularProgress, 
  Tabs, 
  Tab, 
  Divider,
  Chip,
  useTheme,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  IconButton,
  Tooltip,
  Alert,
  LinearProgress
} from '@mui/material';
import { 
  ThumbUp as ThumbUpIcon, 
  ThumbDown as ThumbDownIcon, 
  SentimentNeutral as SentimentNeutralIcon,
  Refresh as RefreshIcon,
  Error as ErrorIcon,
  Warning as WarningIcon,
  CheckCircle as CheckCircleIcon,
  Info as InfoIcon
} from '@mui/icons-material';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8'];

const FeedbackAnalytics = ({ projectId }) => {
  const theme = useTheme();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [data, setData] = useState({
    summary: '',
    stats: {},
    timeline: [],
    typeDistribution: [],
    actionItems: [],
    issues: [],
    suggestions: []
  });
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(5);

  // 获取反馈分析数据
  const fetchFeedbackAnalytics = async () => {
    if (!projectId) return;
    
    setLoading(true);
    setError(null);
    
    try {
      // 获取总体分析
      const [overviewRes, trendsRes] = await Promise.all([
        fetch(`/api/feedback/analysis?projectId=${projectId}`),
        fetch(`/api/feedback/analysis?projectId=${projectId}&trends=true`)
      ]);
      
      if (!overviewRes.ok || !trendsRes.ok) {
        throw new Error('获取反馈分析数据失败');
      }
      
      const overviewData = await overviewRes.json();
      const trendsData = await trendsRes.json();
      
      if (!overviewData.success || !trendsData.success) {
        throw new Error(overviewData.error || trendsData.error || '获取反馈分析数据失败');
      }
      
      setData({
        ...overviewData.data,
        timeline: trendsData.data?.timeline || [],
        typeDistribution: trendsData.data?.typeDistribution || []
      });
      
    } catch (err) {
      console.error('获取反馈分析数据时出错:', err);
      setError(err.message || '获取反馈分析数据时出错');
    } finally {
      setLoading(false);
    }
  };

  // 初始化加载数据
  useEffect(() => {
    if (projectId) {
      fetchFeedbackAnalytics();
    }
  }, [projectId]);

  // 处理标签切换
  const handleTabChange = (event, newValue) => {
    setActiveTab(newValue);
  };

  // 处理分页变化
  const handleChangePage = (event, newPage) => {
    setPage(newPage);
  };

  const handleChangeRowsPerPage = (event) => {
    setRowsPerPage(parseInt(event.target.value, 10));
    setPage(0);
  };

  // 渲染评分分布图表
  const renderRatingDistribution = () => {
    if (!data.stats.ratings) return null;
    
    const ratingData = Object.entries(data.stats.ratings)
      .filter(([_, count]) => count > 0)
      .map(([rating, count]) => ({
        name: `${rating}星`,
        value: count,
        rating: parseInt(rating)
      }))
      .sort((a, b) => a.rating - b.rating);
    
    if (ratingData.length === 0) return null;
    
    return (
      <Card variant="outlined" sx={{ height: '100%' }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>评分分布</Typography>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={ratingData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <RechartsTooltip />
              <Legend />
              <Bar 
                dataKey="value" 
                name="数量" 
                fill={theme.palette.primary.main}
                radius={[4, 4, 0, 0]}
              >
                {ratingData.map((entry, index) => (
                  <Cell 
                    key={`cell-${index}`} 
                    fill={
                      entry.rating >= 4 ? '#4caf50' : 
                      entry.rating <= 2 ? '#f44336' : 
                      theme.palette.warning.main
                    } 
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    );
  };

  // 渲染情感分析图表
  const renderSentimentAnalysis = () => {
    if (!data.stats.sentiment) return null;
    
    const sentimentData = Object.entries(data.stats.sentiment)
      .filter(([_, count]) => count > 0)
      .map(([sentiment, count]) => ({
        name: sentiment === 'POSITIVE' ? '正面' : sentiment === 'NEGATIVE' ? '负面' : '中性',
        value: count,
        sentiment
      }));
    
    if (sentimentData.length === 0) return null;
    
    return (
      <Card variant="outlined" sx={{ height: '100%' }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>情感分析</Typography>
          <Box display="flex" justifyContent="center" alignItems="center" height={200}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={sentimentData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="value"
                  label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                >
                  {sentimentData.map((entry, index) => (
                    <Cell 
                      key={`cell-${index}`} 
                      fill={
                        entry.sentiment === 'POSITIVE' ? '#4caf50' : 
                        entry.sentiment === 'NEGATIVE' ? '#f44336' : 
                        '#ff9800'
                      } 
                    />
                  ))}
                </Pie>
                <RechartsTooltip 
                  formatter={(value, name, props) => [
                    value, 
                    `${props.payload.name} (${(props.payload.percent * 100).toFixed(1)}%)`
                  ]}
                />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </Box>
        </CardContent>
      </Card>
    );
  };

  // 渲染反馈趋势图表
  const renderFeedbackTrends = () => {
    if (!data.timeline || data.timeline.length === 0) return null;
    
    return (
      <Card variant="outlined">
        <CardContent>
          <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
            <Typography variant="h6">反馈趋势</Typography>
            <Box>
              <Tooltip title="刷新数据">
                <IconButton 
                  size="small" 
                  onClick={fetchFeedbackAnalytics}
                  disabled={loading}
                >
                  <RefreshIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Box>
          </Box>
          
          <ResponsiveContainer width="100%" height={300}>
            <BarChart
              data={data.timeline}
              margin={{
                top: 5,
                right: 30,
                left: 20,
                bottom: 5,
              }}
            >
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis yAxisId="left" orientation="left" stroke={theme.palette.primary.main} />
              <YAxis yAxisId="right" orientation="right" stroke={theme.palette.secondary.main} />
              <RechartsTooltip />
              <Legend />
              <Bar yAxisId="left" dataKey="total" name="总反馈数" fill="#8884d8" radius={[4, 4, 0, 0]} />
              <Bar yAxisId="right" dataKey="avgRating" name="平均评分" fill="#82ca9d" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    );
  };

  // 渲染行动项
  const renderActionItems = () => {
    if (!data.actionItems || data.actionItems.length === 0) {
      return (
        <Alert severity="info" sx={{ mt: 2 }}>
          没有待处理的行动项。
        </Alert>
      );
    }
    
    return (
      <Box mt={2}>
        <Grid container spacing={2}>
          {data.actionItems.map((item, index) => (
            <Grid item xs={12} sm={6} md={4} key={index}>
              <Paper 
                variant="outlined" 
                sx={{ 
                  p: 2, 
                  height: '100%',
                  borderLeft: `4px solid ${
                    item.priority === 'high' ? theme.palette.error.main :
                    item.priority === 'medium' ? theme.palette.warning.main :
                    theme.palette.success.main
                  }`
                }}
              >
                <Box display="flex" alignItems="flex-start">
                  {item.priority === 'high' ? (
                    <ErrorIcon color="error" sx={{ mr: 1 }} />
                  ) : item.priority === 'medium' ? (
                    <WarningIcon color="warning" sx={{ mr: 1 }} />
                  ) : (
                    <InfoIcon color="info" sx={{ mr: 1 }} />
                  )}
                  <Box flexGrow={1}>
                    <Typography variant="subtitle1" gutterBottom>
                      {item.title}
                    </Typography>
                    <Typography variant="body2" color="textSecondary" paragraph>
                      {item.description}
                    </Typography>
                    <Box display="flex" justifyContent="space-between" alignItems="center">
                      <Chip 
                        size="small" 
                        label={item.priority === 'high' ? '高优先级' : item.priority === 'medium' ? '中优先级' : '低优先级'} 
                        color={item.priority === 'high' ? 'error' : item.priority === 'medium' ? 'warning' : 'default'}
                        variant="outlined"
                      />
                      {item.count > 0 && (
                        <Typography variant="caption" color="textSecondary">
                          共 {item.count} 项
                        </Typography>
                      )}
                    </Box>
                  </Box>
                </Box>
              </Paper>
            </Grid>
          ))}
        </Grid>
      </Box>
    );
  };

  // 渲染问题列表
  const renderIssues = () => {
    if (!data.issues || data.issues.length === 0) {
      return (
        <Alert severity="info" sx={{ mt: 2 }}>
          没有报告的问题。
        </Alert>
      );
    }
    
    return (
      <Box mt={2}>
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>问题描述</TableCell>
                <TableCell align="right" width={120}>评分</TableCell>
                <TableCell align="right" width={120}>情感</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.issues
                .slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
                .map((issue, index) => (
                  <TableRow key={index} hover>
                    <TableCell>
                      <Typography variant="body2">
                        {issue.content.length > 100 
                          ? `${issue.content.substring(0, 100)}...` 
                          : issue.content}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      {issue.rating ? (
                        <Box display="flex" alignItems="center" justifyContent="flex-end">
                          <Typography variant="body2" color="textSecondary" mr={0.5}>
                            {issue.rating}
                          </Typography>
                          <Box color={theme.palette.warning.main}>
                            ★
                          </Box>
                        </Box>
                      ) : (
                        <Typography variant="body2" color="textSecondary">
                          未评分
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell align="right">
                      {issue.sentiment === 'POSITIVE' ? (
                        <Chip 
                          icon={<ThumbUpIcon fontSize="small" />} 
                          label="正面" 
                          size="small" 
                          color="success"
                          variant="outlined"
                        />
                      ) : issue.sentiment === 'NEGATIVE' ? (
                        <Chip 
                          icon={<ThumbDownIcon fontSize="small" />} 
                          label="负面" 
                          size="small" 
                          color="error"
                          variant="outlined"
                        />
                      ) : (
                        <Chip 
                          icon={<SentimentNeutralIcon fontSize="small" />} 
                          label="中性" 
                          size="small" 
                          color="default"
                          variant="outlined"
                        />
                      )}
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        </TableContainer>
        
        <TablePagination
          rowsPerPageOptions={[5, 10, 25]}
          component="div"
          count={data.issues.length}
          rowsPerPage={rowsPerPage}
          page={page}
          onPageChange={handleChangePage}
          onRowsPerPageChange={handleChangeRowsPerPage}
          labelRowsPerPage="每页行数:"
          labelDisplayedRows={({ from, to, count }) => `${from}-${to} / ${count !== -1 ? count : `超过 ${to}`}`}
        />
      </Box>
    );
  };

  // 渲染建议列表
  const renderSuggestions = () => {
    if (!data.suggestions || data.suggestions.length === 0) {
      return (
        <Alert severity="info" sx={{ mt: 2 }}>
          没有用户建议。
        </Alert>
      );
    }
    
    return (
      <Box mt={2}>
        <Grid container spacing={2}>
          {data.suggestions.map((suggestion, index) => (
            <Grid item xs={12} sm={6} key={index}>
              <Paper variant="outlined" sx={{ p: 2, height: '100%' }}>
                <Typography variant="body2" paragraph>
                  "{suggestion.content}"
                </Typography>
                <Box display="flex" justifyContent="space-between" alignItems="center">
                  <Box>
                    {suggestion.rating && (
                      <Box display="flex" alignItems="center" mr={2}>
                        <Box color={theme.palette.warning.main} mr={0.5}>
                          ★
                        </Box>
                        <Typography variant="caption" color="textSecondary">
                          {suggestion.rating}
                        </Typography>
                      </Box>
                    )}
                  </Box>
                  <Box>
                    <Chip 
                      label={suggestion.type || '建议'} 
                      size="small" 
                      variant="outlined"
                      sx={{ mr: 1 }}
                    />
                    {suggestion.sentiment === 'POSITIVE' && (
                      <ThumbUpIcon fontSize="small" color="success" />
                    )}
                    {suggestion.sentiment === 'NEGATIVE' && (
                      <ThumbDownIcon fontSize="small" color="error" />
                    )}
                  </Box>
                </Box>
              </Paper>
            </Grid>
          ))}
        </Grid>
      </Box>
    );
  };

  // 渲染概览标签页
  const renderOverviewTab = () => (
    <Box>
      <Box mb={3}>
        <Card variant="outlined">
          <CardContent>
            <Box display="flex" justifyContent="space-between" alignItems="center">
              <Typography variant="h6" gutterBottom>反馈概览</Typography>
              <Box>
                <Tooltip title="刷新数据">
                  <IconButton 
                    size="small" 
                    onClick={fetchFeedbackAnalytics}
                    disabled={loading}
                  >
                    <RefreshIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Box>
            </Box>
            
            {data.summary ? (
              <Typography variant="body1" color="textSecondary">
                {data.summary}
              </Typography>
            ) : (
              <Typography variant="body2" color="textSecondary">
                暂无反馈数据。
              </Typography>
            )}
          </CardContent>
        </Card>
      </Box>
      
      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          {renderRatingDistribution()}
        </Grid>
        <Grid item xs={12} md={6}>
          {renderSentimentAnalysis()}
        </Grid>
        <Grid item xs={12}>
          {renderFeedbackTrends()}
        </Grid>
      </Grid>
    </Box>
  );

  // 渲染行动项标签页
  const renderActionItemsTab = () => (
    <Box>
      <Box mb={2}>
        <Typography variant="h6" gutterBottom>待处理行动项</Typography>
        <Typography variant="body2" color="textSecondary" paragraph>
          根据用户反馈生成的待处理行动项。
        </Typography>
      </Box>
      
      {renderActionItems()}
    </Box>
  );

  // 渲染问题标签页
  const renderIssuesTab = () => (
    <Box>
      <Box mb={2}>
        <Typography variant="h6" gutterBottom>报告的问题</Typography>
        <Typography variant="body2" color="textSecondary" paragraph>
          用户报告的问题列表。
        </Typography>
      </Box>
      
      {renderIssues()}
    </Box>
  );

  // 渲染建议标签页
  const renderSuggestionsTab = () => (
    <Box>
      <Box mb={2}>
        <Typography variant="h6" gutterBottom>用户建议</Typography>
        <Typography variant="body2" color="textSecondary" paragraph>
          用户提供的改进建议。
        </Typography>
      </Box>
      
      {renderSuggestions()}
    </Box>
  );

  // 渲染加载状态
  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight={400}>
        <Box textAlign="center">
          <CircularProgress size={60} thickness={4} />
          <Typography variant="body1" color="textSecondary" mt={2}>
            正在加载反馈分析数据...
          </Typography>
        </Box>
      </Box>
    );
  }

  // 渲染错误状态
  if (error) {
    return (
      <Alert 
        severity="error" 
        action={
          <IconButton 
            color="inherit" 
            size="small" 
            onClick={fetchFeedbackAnalytics}
            disabled={loading}
          >
            <RefreshIcon />
          </IconButton>
        }
      >
        <Box>
          <Typography variant="subtitle2" gutterBottom>加载反馈分析数据时出错</Typography>
          <Typography variant="body2">{error}</Typography>
        </Box>
      </Alert>
    );
  }

  // 渲染主界面
  return (
    <Box>
      <Box mb={3}>
        <Tabs 
          value={activeTab} 
          onChange={handleTabChange} 
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
        >
          <Tab label="概览" value="overview" />
          <Tab 
            label={
              <Box display="flex" alignItems="center">
                行动项
                {data.actionItems?.length > 0 && (
                  <Chip 
                    label={data.actionItems.length} 
                    size="small" 
                    color="primary" 
                    sx={{ ml: 1, height: 20, fontSize: '0.7rem' }} 
                  />
                )}
              </Box>
            } 
            value="actions" 
          />
          <Tab 
            label={
              <Box display="flex" alignItems="center">
                问题
                {data.issues?.length > 0 && (
                  <Chip 
                    label={data.issues.length} 
                    size="small" 
                    color="error" 
                    sx={{ ml: 1, height: 20, fontSize: '0.7rem' }} 
                  />
                )}
              </Box>
            } 
            value="issues" 
          />
          <Tab 
            label={
              <Box display="flex" alignItems="center">
                建议
                {data.suggestions?.length > 0 && (
                  <Chip 
                    label={data.suggestions.length} 
                    size="small" 
                    color="success" 
                    sx={{ ml: 1, height: 20, fontSize: '0.7rem' }} 
                  />
                )}
              </Box>
            } 
            value="suggestions" 
          />
        </Tabs>
        <Divider />
      </Box>
      
      {activeTab === 'overview' && renderOverviewTab()}
      {activeTab === 'actions' && renderActionItemsTab()}
      {activeTab === 'issues' && renderIssuesTab()}
      {activeTab === 'suggestions' && renderSuggestionsTab()}
    </Box>
  );
};

export default FeedbackAnalytics;
