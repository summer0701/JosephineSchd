import React from "react";
export default function LegacyDashboard() {
  return (
    <div className="admin-dashboard">
      <div className="admin-section">
        <h3>📊 대시보드</h3>
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-value">15</div>
            <div className="stat-label">사용자</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">8</div>
            <div className="stat-label">강의 신청</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">24</div>
            <div className="stat-label">자료</div>
          </div>
        </div>
      </div>

      <div className="admin-section">
        <h3>📋 최근 신청 목록</h3>
        <div className="admin-table">
          <table>
            <thead>
              <tr>
                <th>이름</th>
                <th>이메일</th>
                <th>신청날짜</th>
                <th>상태</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>김일민</td>
                <td>kim@example.com</td>
                <td>2024-04-12</td>
                <td>
                  <span className="status pending">대기중</span>
                </td>
              </tr>
              <tr>
                <td>이영희</td>
                <td>lee@example.com</td>
                <td>2024-04-11</td>
                <td>
                  <span className="status approved">승인됨</span>
                </td>
              </tr>
              <tr>
                <td>박준호</td>
                <td>park@example.com</td>
                <td>2024-04-10</td>
                <td>
                  <span className="status approved">승인됨</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="admin-section">
        <h3>⚙️ 관리 기능</h3>
        <div className="admin-buttons">
          <button className="admin-action-btn">👥 사용자 관리</button>
          <button className="admin-action-btn">📝 자료 관리</button>
          <button className="admin-action-btn">📧 메시지 관리</button>
          <button className="admin-action-btn">⚡ 설정</button>
        </div>
      </div>
    </div>
  );
}
