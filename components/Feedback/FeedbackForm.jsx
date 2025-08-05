'use client';

import { useState } from 'react';
import { Box, Button, Rating, TextField, Typography, Dialog, DialogTitle, DialogContent, DialogActions, IconButton, Snackbar, Alert, Collapse } from '@mui/material';
import { Close as CloseIcon, ThumbUp as ThumbUpIcon, ThumbDown as ThumbDownIcon, Send as SendIcon } from '@mui/icons-material';

const FeedbackForm = ({ 
  type = 'QUESTION', 
  referenceId, 
  projectId, 
  trigger: Trigger = null,
  onFeedbackSubmitted = () => {}
}) => {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [sentiment, setSentiment] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState({ open: false, success: false, message: '' });
  const [showCommentField, setShowCommentField] = useState(false);

  const handleOpen = () => setOpen(true);
  const handleClose = () => {
    setOpen(false);
    // 重置表单
    setTimeout(() => {
      setRating(0);
      setComment('');
      setSentiment(null);
      setShowCommentField(false);
    }, 300);
  };

  const handleRatingChange = (event, newValue) => {
    setRating(newValue);
    if (newValue > 0 && !showCommentField) {
      setShowCommentField(true);
    }
  };

  const handleSentimentSelect = (selectedSentiment) => {
    setSentiment(selectedSentiment === sentiment ? null : selectedSentiment);
  };

  const handleSubmit = async () => {
    if (rating === 0 && !comment.trim() && !sentiment) {
      setSubmitStatus({
        open: true,
        success: false,
        message: '请提供评分、选择情感或留下评论'
      });
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          projectId,
          type,
          referenceId,
          rating: rating > 0 ? rating : undefined,
          content: comment.trim() || undefined,
          metadata: {
            sentiment,
            userAgent: typeof window !== 'undefined' ? window.navigator.userAgent : '',
            timestamp: new Date().toISOString()
          }
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || '提交反馈时出错');
      }

      setSubmitStatus({
        open: true,
        success: true,
        message: '感谢您的反馈！'
      });

      // 通知父组件反馈已提交
      onFeedbackSubmitted(data.data);

      // 1秒后自动关闭对话框
      setTimeout(() => {
        handleClose();
      }, 1000);
    } catch (error) {
      console.error('提交反馈时出错:', error);
      setSubmitStatus({
        open: true,
        success: false,
        message: error.message || '提交反馈时出错，请稍后再试'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCloseSnackbar = () => {
    setSubmitStatus(prev => ({ ...prev, open: false }));
  };

  const feedbackTypeLabels = {
    QUESTION: '问题',
    ANSWER: '答案',
    DATASET: '数据集'
  };

  return (
    <>
      {Trigger ? (
        <span onClick={handleOpen}>
          <Trigger />
        </span>
      ) : (
        <Button 
          variant="outlined" 
          size="small"
          onClick={handleOpen}
          startIcon={<SendIcon />}
        >
          提供反馈
        </Button>
      )}

      <Dialog 
        open={open} 
        onClose={handleClose}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          <Box display="flex" justifyContent="space-between" alignItems="center">
            <Typography variant="h6">
              提供反馈 - {feedbackTypeLabels[type] || type}
            </Typography>
            <IconButton
              aria-label="close"
              onClick={handleClose}
              sx={{
                position: 'absolute',
                right: 8,
                top: 8,
                color: (theme) => theme.palette.grey[500],
              }}
            >
              <CloseIcon />
            </IconButton>
          </Box>
        </DialogTitle>
        
        <DialogContent dividers>
          <Box mb={3}>
            <Typography variant="subtitle1" gutterBottom>
              您如何评价此{feedbackTypeLabels[type] || type.toLowerCase()}？
            </Typography>
            <Box display="flex" justifyContent="center" my={2}>
              <Rating
                name="feedback-rating"
                value={rating}
                onChange={handleRatingChange}
                size="large"
                precision={1}
              />
            </Box>
          </Box>

          <Box mb={3}>
            <Typography variant="subtitle1" gutterBottom>
              您的整体感受是？
            </Typography>
            <Box display="flex" gap={2} mt={1}>
              <Button
                variant={sentiment === 'POSITIVE' ? 'contained' : 'outlined'}
                color="success"
                startIcon={<ThumbUpIcon />}
                onClick={() => handleSentimentSelect('POSITIVE')}
                fullWidth
              >
                满意
              </Button>
              <Button
                variant={sentiment === 'NEUTRAL' ? 'contained' : 'outlined'}
                color="info"
                onClick={() => handleSentimentSelect('NEUTRAL')}
                fullWidth
              >
                一般
              </Button>
              <Button
                variant={sentiment === 'NEGATIVE' ? 'contained' : 'outlined'}
                color="error"
                startIcon={<ThumbDownIcon />}
                onClick={() => handleSentimentSelect('NEGATIVE')}
                fullWidth
              >
                不满意
              </Button>
            </Box>
          </Box>

          <Collapse in={showCommentField || comment.length > 0}>
            <Box mb={2}>
              <Typography variant="subtitle1" gutterBottom>
                请分享您的想法（可选）
              </Typography>
              <TextField
                fullWidth
                multiline
                rows={4}
                variant="outlined"
                placeholder="您的反馈将帮助我们改进..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
            </Box>
          </Collapse>

          <Typography variant="body2" color="textSecondary">
            您的反馈对我们非常重要，将帮助我们改进产品。
          </Typography>
        </DialogContent>
        
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={handleClose} disabled={isSubmitting}>
            取消
          </Button>
          <Button
            variant="contained"
            color="primary"
            onClick={handleSubmit}
            disabled={isSubmitting || (rating === 0 && !comment.trim() && !sentiment)}
            startIcon={<SendIcon />}
          >
            {isSubmitting ? '提交中...' : '提交反馈'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={submitStatus.open}
        autoHideDuration={6000}
        onClose={handleCloseSnackbar}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert 
          onClose={handleCloseSnackbar} 
          severity={submitStatus.success ? 'success' : 'error'}
          variant="filled"
          sx={{ width: '100%' }}
        >
          {submitStatus.message}
        </Alert>
      </Snackbar>
    </>
  );
};

export default FeedbackForm;
